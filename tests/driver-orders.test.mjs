// What a driver can read: the orders in hand, one order, and how the old ones ended
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { addDriver, addOnTheWay, address, deliver, fail, get, openOrder } from "./driver.helpers.mjs";
import { addOrder, prisma, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const { getToday } = await load("app/[locale]/(admin)/admin/orders/_utils/orders-filters.utils.ts");

let admin, customer;
before(async () => {
    admin = await signUp({ role: "admin" });
    customer = await signUp();
    await prisma.restaurantSettings.create({ data: { nameAr: "Test", timezone: "Africa/Cairo" } });
});
after(() => stop(prisma));

const addFinished = async (driver, data, order = {}) => {
    const status = data.status === "FAILED" ? "FAILED_DELIVERY" : "DELIVERED";
    const { id, number } = await addOrder(customer.id, {
        status, ...order, attempts: { create: { attemptNumber: 1, driverId: driver.id, assignedById: admin.id, ...data } },
    });
    const attempt = await prisma.deliveryAttempt.findFirst({ where: { orderId: id } });
    return { id, number, attemptId: attempt.id };
};

test("the list has only this driver's orders on the way", async () => {
    const [driver, other] = [await addDriver(), await addDriver()];
    const order = await addOnTheWay(customer.id, driver, admin.id);
    await addOnTheWay(customer.id, other, admin.id);
    await addFinished(driver, { status: "CANCELLED", completedAt: new Date() }, { status: "OUT_FOR_DELIVERY" });

    const { status, data } = await get("orders", driver);
    assert.equal(status, 200);
    assert.deepEqual(data.today, { delivered: 0, failed: 0 });
    // A delivery from before trips has already left, without one
    assert.deepEqual([data.isAvailable, data.state, data.trip], [true, "ON_THE_WAY", null]);
    assert.equal(data.orders.length, 1);
    const [{ assignedAt, ...card }] = data.orders;
    assert.ok(Date.parse(assignedAt));
    assert.deepEqual(card, {
        attemptId: order.attemptId, orderNumber: order.number, customerName: "Mona Customer", customerPhone: "01112223334",
        address: { formattedAddress: address.formattedAddress, latitude: address.latitude, longitude: address.longitude, landmark: address.landmark, zoneName: address.zoneName },
        total: "120.00", paymentStatus: "UNPAID", cashToCollect: "120.00",
    });
});

test("today's counts start at the restaurant's midnight", async () => {
    let day, today;
    do {
        day = getToday("Africa/Cairo");
        const driver = await addDriver();
        // A number, because Prisma drops the offset of a raw date with a time zone
        const [{ start }] = await prisma.$queryRaw`
            SELECT (EXTRACT(EPOCH FROM ${day}::date::timestamp AT TIME ZONE 'Africa/Cairo') * 1000)::float8 AS "start"`;
        await addFinished(driver, { status: "DELIVERED", completedAt: new Date(start) });
        await addFinished(driver, { status: "FAILED", failureReason: "NO_ANSWER", completedAt: new Date(start) });
        await addFinished(driver, { status: "DELIVERED", completedAt: new Date(start - 1) });
        today = (await get("orders", driver)).data.today;
        // Midnight passed while this ran, so do it again for the new day
    } while (day !== getToday("Africa/Cairo"));
    assert.deepEqual(today, { delivered: 1, failed: 1 });
});

test("one order has what the delivery needs, from what the order saved", async () => {
    const driver = await addDriver();
    const { attemptId, number } = await addOnTheWay(customer.id, driver, admin.id, {
        items: { create: { productNameAr: "كبدة", productNameEn: "Liver", categoryNameAr: "ساندوتشات", quantity: 2, unitPrice: 50, lineTotal: 100, extras: { create: { nameAr: "طحينة", nameEn: "Tahini", quantityPerItem: 1, unitPrice: 5 } } } },
    });
    const { data } = await openOrder(driver, attemptId);
    assert.deepEqual([data.status, data.orderNumber, data.total, data.address], ["ASSIGNED", number, "120.00", address]);
    const [{ id, extras: [extra], ...item }] = data.items;
    assert.ok(id);
    assert.deepEqual(item, { productNameAr: "كبدة", productNameEn: "Liver", variantNameAr: null, variantNameEn: null, quantity: 2, weightGrams: null });
    assert.deepEqual(extra, { id: extra.id, nameAr: "طحينة", nameEn: "Tahini", quantityPerItem: 1 });
    for (const secret of [customer.id, customer.email, admin.id]) assert.equal(JSON.stringify(data).includes(secret), false);
});

test("someone else's, withdrawn and missing orders all get the same answer", async () => {
    const [driver, other] = [await addDriver(), await addDriver()];
    const { attemptId, id } = await addOnTheWay(customer.id, other, admin.id);
    const withdrawn = await addFinished(driver, { status: "CANCELLED", completedAt: new Date() }, { status: "OUT_FOR_DELIVERY" });
    const missing = await openOrder(driver, "missing");
    assert.equal(missing.status, 404);
    // The order's own id isn't a way in either
    for (const value of [attemptId, id, withdrawn.attemptId, withdrawn.id]) {
        const result = await openOrder(driver, value);
        assert.deepEqual([result.status, result.data], [404, missing.data]);
    }
});

test("a finished order keeps nothing about the customer's phone or address", async () => {
    const driver = await addDriver();
    for (const [finish, wanted] of [
        [(id) => deliver(driver, id), { status: "DELIVERED", collected: "120.00" }],
        [(id) => fail(driver, id, { body: { reason: "OTHER", note: "Street closed" } }), { status: "FAILED", failureReason: "OTHER", failureNote: "Street closed" }],
    ]) {
        const { attemptId, number } = await addOnTheWay(customer.id, driver, admin.id);
        const result = await finish(attemptId);
        assert.equal(result.status, 200);
        const { data } = await openOrder(driver, attemptId);
        assert.deepEqual(data, { ...wanted, attemptId, orderNumber: number, completedAt: data.completedAt });
        assert.deepEqual(data, result.data);
    }
});

test("the history is the driver's own, newest first, split by how it ended", async () => {
    const [driver, other] = [await addDriver(), await addDriver()];
    const at = (minute) => new Date(Date.UTC(2026, 0, 1, 10, minute));
    const delivered = [];
    for (let i = 0; i < 12; i++) delivered.unshift((await addFinished(driver, { status: "DELIVERED", completedAt: at(i) })).attemptId);
    const failed = await addFinished(driver, { status: "FAILED", failureReason: "PHONE_OFF", failureNote: "Twice", completedAt: at(30) });
    await addFinished(driver, { status: "CANCELLED", completedAt: at(31) }, { status: "OUT_FOR_DELIVERY" });
    await addFinished(other, { status: "DELIVERED", completedAt: at(32) });
    await addOnTheWay(customer.id, driver, admin.id);

    const first = (await get("history", driver, "?limit=10")).data;
    const second = (await get("history", driver, "?limit=10&page=2")).data;
    assert.deepEqual([...first.data, ...second.data].map(({ attemptId }) => attemptId), delivered);
    assert.deepEqual([first.pagination.total, first.pagination.totalPages, second.pagination.hasNextPage], [12, 2, false]);

    const { data } = (await get("history", driver, "?outcome=failed")).data;
    assert.deepEqual(data, [{
        attemptId: failed.attemptId, orderNumber: failed.number, completedAt: at(30).toISOString(), status: "FAILED",
        failureReason: "PHONE_OFF", failureNote: "Twice", customerName: "Test User",
    }]);
    for (const text of ["01000000000", "customerPhone", "address"]) assert.equal(JSON.stringify(first).includes(text), false);
    for (const query of ["?outcome=cancelled", "?page=0", "?limit=1000"]) assert.equal((await get("history", driver, query)).status, 400, query);
});
