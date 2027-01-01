import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { addOrder, adminOrderDetails, adminOrders, prisma, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const { OrderAction, OrderStatus } = await load("../generated/prisma/enums.ts");

let admin, customer, driverA, driverB, product;
const get = async (id) => {
    const { status, data } = await adminOrderDetails(id, { headers: admin.cookie });
    assert.equal(status, 200, id);
    assert.equal(data.success, true);
    return data.data;
};
const at = (minute) => new Date(Date.UTC(2026, 5, 27, 11, minute));
const iso = (minute) => at(minute).toISOString();

async function addDriver(name, phoneNumber) {
    const { id } = await signUp({ role: "driver", name, phoneNumber });
    const { number } = await prisma.driverProfile.create({ data: { userId: id } });
    return { id, number, name, phone: phoneNumber };
}

// Saved from the newest, so the row order can't give the right answer by luck
async function addAttempts(orderId, attempts) {
    for (const [i, [driver, status, data]] of [...attempts.entries()].reverse()) {
        await prisma.deliveryAttempt.create({
            data: { orderId, driverId: driver.id, attemptNumber: i + 1, status, assignedById: admin.id, assignedAt: at(i), ...data },
        });
    }
}
const addEvents = (orderId, events) =>
    prisma.orderEvent.createMany({ data: events.map((event) => ({ orderId, ...event })).reverse() });

const lunch = {
    productNameAr: "سندوتش كبدة",
    productNameEn: "Liver sandwich",
    categoryNameAr: "السندوتشات",
    variantNameAr: "فينو",
    variantNameEn: "Fino bread",
    quantity: 2,
    unitPrice: "60",
    lineTotal: "130",
    customerNotes: "بدون شطة",
};
const savedAddress = {
    formattedAddress: "المعادي، شارع ٩",
    latitude: 29.960123,
    longitude: 31.257601,
    buildingNumber: "12",
    floor: "2",
    apartment: "7",
    landmark: "بجوار مدخل الصيدلية",
    deliveryNotes: "اتصل عند الوصول، من فضلك.",
    zoneName: "المعادي",
};

before(async () => {
    admin = await signUp({ role: "admin", name: "Maryam" });
    customer = await signUp({ phoneNumber: "01099999999" });
    driverA = await addDriver("Karim", "01033345678");
    driverB = await addDriver("Seif", null);
    const category = await prisma.category.create({ data: { nameAr: "قسم", slug: "category" } });
    product = await prisma.product.create({
        data: {
            sku: "p1", slug: "p1", categoryId: category.id, nameAr: "اسم جديد", nameEn: "New name", basePrice: 999,
            variants: { create: { nameAr: "حجم جديد", price: 999 } },
        },
        include: { variants: true },
    });
});
after(() => stop(prisma));

test("only an active admin gets in, and access is checked before the order", async () => {
    const order = await addOrder(customer.id);
    const refused = async (user, status) => {
        for (const headers of user ? [user.cookie, user.bearer] : [{}, { authorization: "Bearer made-up" }, { cookie: "better-auth.session_token=made-up" }]) {
            // The same answer for a real order, a missing one and a bad id
            for (const id of [order.id, "missing", "bad id"]) {
                const result = await adminOrderDetails(id, { headers });
                assert.equal(result.status, status);
                assert.equal(result.headers.get("cache-control"), "private, no-store");
                assert.deepEqual(Object.keys(result.data), ["error"]);
            }
        }
    };
    await refused(null, 401);
    for (const data of [
        {}, { role: "driver" }, { role: "admin", banned: true }, { role: "admin", archivedAt: new Date() },
    ]) await refused(await signUp(data), 403);
    // Not even for their own order
    await refused(customer, 403);

    const user = await signUp({ role: "admin" });
    for (const headers of [user.cookie, user.bearer]) {
        const result = await adminOrderDetails(order.id, { headers });
        assert.equal(result.status, 200);
        assert.equal(result.headers.get("cache-control"), "private, no-store");
    }
});

test("a role or user id sent by the client is ignored", async () => {
    const { id } = await addOrder(customer.id);
    const headers = { ...customer.bearer, role: "admin", "x-user-id": admin.id };
    assert.equal((await adminOrderDetails(id, { headers, query: `?role=admin&userId=${admin.id}` })).status, 403);
});

test("bad ids give a 400 and unknown ids a 404", async () => {
    const check = async (id, status, error) => {
        const result = await adminOrderDetails(id, { headers: admin.cookie });
        assert.deepEqual([result.status, result.data], [status, { error }], JSON.stringify(id));
        assert.equal(result.headers.get("cache-control"), "private, no-store");
    };
    for (const id of ["", " ", "\t\n", "a b", "abc\n", "a\0b", "../orders", "a'b", "طلب", "a".repeat(101)]) await check(id, 400, "Invalid data");
    const { number } = await addOrder(customer.id);
    // The number people see is not the id
    for (const id of ["missing", "sample-1", "a".repeat(100), String(number)]) await check(id, 404, "Order not found");
});

test("sample ids and Prisma's ids both work, with nothing but an order saved", async () => {
    for (const order of [await addOrder(customer.id, { id: "sample-1042" }), await addOrder(customer.id)]) {
        const data = await get(order.id);
        assert.deepEqual([data.id, data.number], [order.id, order.number]);
        assert.deepEqual([data.deliveryAddress, data.driver, data.deliveredAt], [null, null, null]);
        assert.deepEqual([data.items, data.deliveryAttempts, data.events], [[], [], []]);
    }
});

test("the full order, field by field", async () => {
    const order = await addOrder(customer.id, {
        customerName: "نور أحمد", customerPhone: "01012345678", createdAt: at(26), updatedAt: at(41), status: "OUT_FOR_DELIVERY",
        subtotal: "130", deliveryFee: "34", total: "164",
        deliveryAddress: { create: savedAddress },
        items: { create: { id: "item-1", ...lunch, extras: { create: { id: "extra-1", nameAr: "طحينة", nameEn: "Tahini", unitPrice: "5" } } } },
        attempts: { create: { id: "attempt-1", attemptNumber: 1, driverId: driverA.id, assignedById: admin.id, assignedAt: at(41) } },
        events: { create: { id: "event-1", action: "CREATED", toStatus: "PENDING", actorId: customer.id, createdAt: at(26) } },
    });
    // Exact, so a new private field can't slip in unnoticed
    assert.deepEqual(await get(order.id), {
        id: order.id,
        number: order.number,
        status: "OUT_FOR_DELIVERY",
        createdAt: iso(26),
        updatedAt: iso(41),
        deliveredAt: null,
        source: "WEBSITE", operator: null,
        customer: { guest: false, name: "نور أحمد", phone: "01012345678" },
        deliveryAddress: savedAddress,
        items: [{
            id: "item-1", ...lunch, unitPrice: "60.00", lineTotal: "130.00", weightGrams: null,
            extras: [{ id: "extra-1", nameAr: "طحينة", nameEn: "Tahini", quantityPerItem: 1, unitPrice: "5.00" }],
        }],
        subtotal: "130.00",
        couponCode: null,
        discount: "0.00",
        deliveryFee: "34.00",
        total: "164.00",
        paymentMethod: "CASH_ON_DELIVERY",
        paymentStatus: "UNPAID",
        driver: { ...driverA, attemptStatus: "ASSIGNED" },
        // An older delivery, made without a trip
        activeDelivery: { attemptId: "attempt-1", driverId: driverA.id, trip: null },
        deliveryAttempts: [{
            id: "attempt-1", attemptNumber: 1, status: "ASSIGNED", driver: driverA, assignedAt: iso(41),
            assignedBy: { id: admin.id, name: "Maryam" }, completedAt: null, failureReason: null, failureNote: null,
            resolution: null, resolutionNote: null, resolvedAt: null, resolvedBy: null,
        }],
        events: [{
            id: "event-1", action: "CREATED", fromStatus: null, toStatus: "PENDING", reason: null, createdAt: iso(26),
            actor: { id: customer.id, name: "Test User" },
        }],
    });
});

test("every status works, and payment never follows it", async () => {
    for (const status of Object.values(OrderStatus)) {
        for (const paymentStatus of ["UNPAID", "COLLECTED"]) {
            const order = await addOrder(customer.id, { status, paymentStatus, deliveredAt: status === "DELIVERED" ? at(50) : null });
            const data = await get(order.id);
            assert.deepEqual([data.status, data.paymentStatus], [status, paymentStatus]);
            assert.equal(data.deliveredAt, status === "DELIVERED" ? iso(50) : null);
        }
    }
});

test("items keep their variants, weights, extras and money as they were saved", async () => {
    const order = await addOrder(customer.id, {
        subtotal: "9999999999.99", deliveryFee: "0", total: "0.1",
        items: {
            create: [
                {
                    id: "a", ...lunch,
                    // A total that doesn't add up still comes back as saved
                    lineTotal: "77.7",
                    extras: { create: [{ id: "e1", nameAr: "طحينة", unitPrice: "5" }, { id: "e2", nameAr: "جبنة", nameEn: "Cheese", unitPrice: "7.25", quantityPerItem: 3 }] },
                },
                { id: "b", productNameAr: "كفتة", categoryNameAr: "مشويات", quantity: 1, weightGrams: 350, unitPrice: "400.5", lineTotal: "140.18" },
            ],
        },
    });
    const data = await get(order.id);
    assert.deepEqual([data.subtotal, data.deliveryFee, data.total], ["9999999999.99", "0.00", "0.10"]);
    assert.deepEqual(data.items.map(({ id, weightGrams, unitPrice, lineTotal }) => [id, weightGrams, unitPrice, lineTotal]), [
        ["a", null, "60.00", "77.70"],
        ["b", 350, "400.50", "140.18"],
    ]);
    assert.deepEqual(data.items[0].extras, [
        { id: "e1", nameAr: "طحينة", nameEn: null, quantityPerItem: 1, unitPrice: "5.00" },
        { id: "e2", nameAr: "جبنة", nameEn: "Cheese", quantityPerItem: 3, unitPrice: "7.25" },
    ]);
    const { productNameEn, variantNameAr, variantNameEn, customerNotes, extras } = data.items[1];
    assert.deepEqual([productNameEn, variantNameAr, variantNameEn, customerNotes, extras], [null, null, null, null, []]);
});

test("changes to the menu, the profile and the saved address don't reach old orders", async () => {
    const own = await signUp({ name: "Old name", phoneNumber: "01000000001" });
    const home = await prisma.address.create({ data: { customerId: own.id, label: "Home", formattedAddress: "Old street", latitude: 5, longitude: 5 } });
    const order = await addOrder(own.id, {
        customerName: "Old name", customerPhone: "01000000001",
        deliveryAddress: { create: { formattedAddress: "Old street", latitude: 5, longitude: 5 } },
        items: {
            create: {
                ...lunch, productId: product.id, variantId: product.variants[0].id,
                extras: { create: { nameAr: "طحينة", unitPrice: "5", extraProductId: product.id } },
            },
        },
    });
    const saved = await get(order.id);
    assert.deepEqual([saved.items[0].productNameEn, saved.items[0].variantNameEn, saved.items[0].unitPrice], ["Liver sandwich", "Fino bread", "60.00"]);

    await prisma.user.update({ where: { id: own.id }, data: { name: "New name", phoneNumber: "01000000002" } });
    await prisma.address.update({ where: { id: home.id }, data: { formattedAddress: "New street", latitude: 9 } });
    await prisma.product.update({ where: { id: product.id }, data: { nameEn: "Other", basePrice: 1, status: "ARCHIVED" } });
    assert.deepEqual(await get(order.id), saved);

    await prisma.address.delete({ where: { id: home.id } });
    await prisma.productVariant.deleteMany({ where: { productId: product.id } });
    await prisma.product.delete({ where: { id: product.id } });
    assert.deepEqual(await get(order.id), saved);
});

test("the driver comes from the latest attempt, the same as in the orders list", async () => {
    const cases = [
        [[], null],
        [[[driverA, "ASSIGNED"]], [driverA, "ASSIGNED"]],
        [[[driverA, "DELIVERED"]], [driverA, "DELIVERED"]],
        [[[driverA, "FAILED"]], [driverA, "FAILED"]],
        [[[driverA, "FAILED"], [driverB, "ASSIGNED"]], [driverB, "ASSIGNED"]],
        [[[driverB, "CANCELLED"]], null],
        // The one who failed before is not the driver now
        [[[driverA, "FAILED"], [driverB, "CANCELLED"]], null],
        [[[driverB, "CANCELLED"], [driverA, "DELIVERED"]], [driverA, "DELIVERED"]],
    ];
    for (const [attempts, expected] of cases) {
        const order = await addOrder(customer.id);
        await addAttempts(order.id, attempts);
        const data = await get(order.id);
        assert.deepEqual(data.driver, expected && { ...expected[0], attemptStatus: expected[1] });
        assert.deepEqual(
            data.deliveryAttempts.map(({ attemptNumber, driver, status }) => [attemptNumber, driver, status]),
            attempts.map(([driver, status], i) => [i + 1, driver, status]),
        );
        const { data: list } = await adminOrders(`?search=%23${order.number}`, { headers: admin.cookie });
        const { id, number, name } = expected?.[0] ?? {};
        assert.deepEqual(list.data[0].driver, expected && { id, number, name });
    }
});

test("open, reassigned and closed failures can be told apart", async () => {
    const failed = { completedAt: at(6), failureReason: "NO_ANSWER", failureNote: "No reply after two tries" };
    const resolved = (resolution) => ({ resolution, resolutionNote: "Called the customer", resolvedAt: at(9), resolvedById: admin.id });
    const add = async (status, attempts) => {
        const order = await addOrder(customer.id, { status });
        await addAttempts(order.id, attempts);
        return get(order.id);
    };

    const open = await add("FAILED_DELIVERY", [[driverA, "FAILED", failed]]);
    const { failureReason, failureNote, completedAt, resolution, resolvedAt, resolvedBy } = open.deliveryAttempts[0];
    assert.deepEqual([failureReason, failureNote, completedAt], ["NO_ANSWER", failed.failureNote, iso(6)]);
    assert.deepEqual([resolution, resolvedAt, resolvedBy], [null, null, null]);

    const reassigned = await add("OUT_FOR_DELIVERY", [[driverA, "FAILED", { ...failed, ...resolved("REASSIGNED") }], [driverB, "ASSIGNED"]]);
    assert.deepEqual([reassigned.driver.id, reassigned.deliveryAttempts[0].driver.id], [driverB.id, driverA.id]);
    assert.deepEqual([reassigned.deliveryAttempts[0].resolution, reassigned.deliveryAttempts[0].failureReason], ["REASSIGNED", "NO_ANSWER"]);
    assert.equal(reassigned.deliveryAttempts[1].resolution, null);

    const closed = await add("FAILED_DELIVERY", [[driverA, "FAILED", { ...failed, ...resolved("CLOSED") }]]);
    // Closing isn't a status of its own
    assert.equal(closed.status, "FAILED_DELIVERY");
    const [attempt] = closed.deliveryAttempts;
    assert.deepEqual([attempt.resolution, attempt.resolutionNote, attempt.resolvedAt], ["CLOSED", "Called the customer", iso(9)]);
    assert.deepEqual(attempt.resolvedBy, { id: admin.id, name: "Maryam" });
});

test("the activity is oldest first, with every action, reason and actor as saved", async () => {
    const order = await addOrder(customer.id);
    const actions = Object.values(OrderAction);
    await addEvents(order.id, actions.map((action, i) => ({
        action, toStatus: "PENDING", fromStatus: i ? "PENDING" : null, createdAt: at(i),
        reason: ["REJECTED", "CANCELLED", "DELIVERY_FAILED", "FAILURE_CLOSED"].includes(action) ? `why ${action}` : null,
        actorId: i % 2 ? admin.id : null,
    })));
    const { events } = await get(order.id);
    assert.deepEqual(events.map(({ action, createdAt }) => [action, createdAt]), actions.map((action, i) => [action, iso(i)]));
    for (const [i, { actor, reason, action }] of events.entries()) {
        assert.deepEqual(actor, i % 2 ? { id: admin.id, name: "Maryam" } : null);
        assert.equal(reason, ["REJECTED", "CANCELLED", "DELIVERY_FAILED", "FAILURE_CLOSED"].includes(action) ? `why ${action}` : null);
    }
});

test("events with the same time always come in the same order", async () => {
    const order = await addOrder(customer.id);
    const event = { action: "ACCEPTED", toStatus: "IN_PROGRESS", createdAt: at(1) };
    await addEvents(order.id, [{ ...event, id: "tie-b" }, { ...event, id: "tie-c" }, { ...event, id: "tie-a" }, { ...event, id: "tie-z", createdAt: at(0) }]);
    assert.deepEqual((await get(order.id)).events.map(({ id }) => id), ["tie-z", "tie-a", "tie-b", "tie-c"]);
});

test("events without attempts, like the sample orders, add nothing made up", async () => {
    const order = await addOrder(customer.id, { status: "DELIVERED" });
    await addEvents(order.id, [
        { action: "ASSIGNED", toStatus: "OUT_FOR_DELIVERY", createdAt: at(1) },
        { action: "DELIVERED", toStatus: "DELIVERED", createdAt: at(2) },
    ]);
    const data = await get(order.id);
    assert.deepEqual([data.driver, data.deliveryAttempts, data.deliveredAt, data.events.length], [null, [], null, 2]);
});

test("reading changes nothing and shows only this order, without private fields", async () => {
    const rows = async () => JSON.stringify(await Promise.all([
        prisma.order.findMany({ orderBy: { id: "asc" } }), prisma.orderAddress.findMany({ orderBy: { orderId: "asc" } }),
        prisma.orderItem.findMany({ orderBy: { id: "asc" } }), prisma.orderItemExtra.findMany({ orderBy: { id: "asc" } }),
        prisma.deliveryAttempt.findMany({ orderBy: { id: "asc" } }), prisma.orderEvent.findMany({ orderBy: { id: "asc" } }),
        prisma.user.findMany({ orderBy: { id: "asc" } }), prisma.notification.count(),
    ]));
    const start = await rows();
    const orders = await prisma.order.findMany({ select: { id: true, submissionKey: true } });
    for (const { id, submissionKey } of orders) {
        const text = JSON.stringify(await get(id));
        for (const other of orders) assert.equal(text.includes(`"${other.id}"`), other.id === id);
        for (const secret of [submissionKey, "submissionKey", "customerId", "@example.com", "email", "role", "banned", "archivedAt", "password", "token", "01099999999"]) {
            assert.ok(!text.includes(`"${secret}"`) && !(secret.startsWith("@") && text.includes(secret)), secret);
        }
    }
    assert.equal(await rows(), start);
});

test("a database failure gives a plain 500", async (t) => {
    t.mock.method(console, "error", () => {});
    const { id } = await addOrder(customer.id);
    await prisma.$executeRaw`ALTER TABLE "OrderItem" RENAME TO "Broken"`;
    const { status, data, headers } = await adminOrderDetails(id, { headers: admin.cookie });
    await prisma.$executeRaw`ALTER TABLE "Broken" RENAME TO "OrderItem"`;
    assert.deepEqual([status, data], [500, { error: "Something went wrong" }]);
    assert.equal(headers.get("cache-control"), "private, no-store");
});
