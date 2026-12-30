import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { NextRequest } from "next/server.js";
import { addAddress, addOrder, addZone, orderAction, placeOrder, prisma, signUp } from "./helpers.mjs";
import { seedMenu } from "./fixtures.mjs";
import { load, requestHeaders, stop } from "./setup.mjs";

const { GET } = await load("app/api/orders/[orderId]/route.ts");
const { getCustomerOrderByNumber } = await load("app/[locale]/(customer)/account/orders/_services/order.service.ts");

let customer, other, admin, order;
before(async () => {
    customer = await signUp({ phoneNumber: "01012345678", name: "Test Customer" });
    other = await signUp();
    admin = await signUp({ role: "admin" });
    order = await addOrder(customer.id);
});
after(() => stop(prisma));

async function read(orderId, headers = customer.cookie, query = "") {
    const request = new NextRequest("http://localhost:3000/api/orders/" + encodeURIComponent(orderId) + query, { headers });
    const response = await requestHeaders.run(request.headers, () => GET(request, { params: Promise.resolve({ orderId }) }));
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    return { status: response.status, body: await response.json() };
}

test("authentication and account status are checked before parameters", async () => {
    for (const headers of [{}, { authorization: "Bearer invalid" }]) {
        assert.equal((await read("bad!", headers)).status, 401);
    }
    const expired = await signUp();
    await prisma.session.deleteMany({ where: { userId: expired.id } });
    assert.equal((await read(order.id, expired.cookie)).status, 401);
    for (const data of [{ role: "admin" }, { role: "driver" }, { banned: true }, { archivedAt: new Date() }]) {
        const account = await signUp(data);
        for (const headers of [account.cookie, account.bearer]) {
            assert.equal((await read("bad!", headers)).status, 403);
        }
    }
});

test("cookie, bearer and multi-role customers can see their own orders", async () => {
    const multi = await signUp({ role: "admin,user" });
    for (const [user, own] of [[customer, order], [multi, await addOrder(multi.id)]]) {
        for (const headers of [user.cookie, user.bearer]) {
            const { status, body } = await read(own.id, headers);
            assert.equal(status, 200);
            assert.equal(body.success, true);
            assert.equal(body.data.id, own.id);
            assert.equal(body.data.number, own.number);
        }
    }
});

test("an order number, unknown id and another customer's order all return the same 404", async () => {
    const missing = await read("missing");
    assert.equal(missing.status, 404);
    assert.deepEqual(await read(String(order.number)), missing);
    for (const headers of [other.bearer, other.cookie]) {
        assert.deepEqual(await read(order.id, headers, "?customerId=" + customer.id), missing);
    }
    assert.equal(await getCustomerOrderByNumber(other.id, String(order.number)), null);
    for (const bad of ["", " ", "a/b", "a.b", "x".repeat(101)]) assert.equal((await read(bad)).status, 400);
});

test("legacy orders support null address, no items, incomplete history and decimal amounts", async () => {
    const deliveredAt = new Date("2026-01-05T13:20:00Z");
    const row = await addOrder(customer.id, {
        status: "DELIVERED", deliveredAt, subtotal: "17.35", deliveryFee: "0.75", total: "18.10",
    });
    assert.deepEqual((await read(row.id)).body, { success: true, data: {
        id: row.id, number: row.number, status: "DELIVERED", deliveredAt: deliveredAt.toISOString(),
        subtotal: "17.35", deliveryFee: "0.75", total: "18.10", paymentMethod: "CASH_ON_DELIVERY",
        paymentStatus: "UNPAID", createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(),
        deliveryAddress: null, items: [], statusHistory: [],
    } });
});

test("creation, transitions and deterministic ties are visible without internal notes or actors", async () => {
    const row = await addOrder(customer.id, { status: "OUT_FOR_DELIVERY" });
    const time = new Date("2026-01-03T00:00:00Z");
    const created = new Date("2026-01-02T00:00:00Z");
    await prisma.orderEvent.createMany({ data: [
        { id: "evt-b", action: "ASSIGNED", fromStatus: "IN_PROGRESS", toStatus: "OUT_FOR_DELIVERY", createdAt: time },
        { id: "evt-z", action: "CREATED", fromStatus: null, toStatus: "PENDING", createdAt: created },
        { id: "evt-a", action: "ACCEPTED", fromStatus: "PENDING", toStatus: "IN_PROGRESS", createdAt: time },
        { id: "evt-c", action: "REASSIGNED", fromStatus: "OUT_FOR_DELIVERY", toStatus: "OUT_FOR_DELIVERY", createdAt: time },
    ].map(event => ({ ...event, orderId: row.id, actorId: admin.id, reason: "Internal reason" })) });
    const { data } = (await read(row.id)).body;
    assert.deepEqual(data.statusHistory, [
        { status: "PENDING", createdAt: created.toISOString() },
        { status: "IN_PROGRESS", createdAt: time.toISOString() },
        { status: "OUT_FOR_DELIVERY", createdAt: time.toISOString() },
    ]);
    assert.ok(!JSON.stringify(data).includes("Internal reason"));
    assert.ok(!JSON.stringify(data).includes(admin.id));
});

test("real checkout and admin acceptance keep immutable snapshots and the existing account page contract", async () => {
    const menu = await seedMenu();
    await addZone(0, 10, 20);
    const addressId = await addAddress(customer);
    await prisma.restaurantSettings.create({ data: { nameAr: "Test", isOpen: true } });
    const body = { submissionKey: crypto.randomUUID(), addressId, buildingNumber: "12", floor: "3",
        deliveryNotes: "Call first", items: [
            { productSlug: "hawawshi", variantId: menu.hawawshi.spicy, weightGrams: null, quantity: 2, customerNotes: "No onions", extraSlugs: ["extra-tahini"] },
            { productSlug: "lamb-chops-kilo", variantId: null, weightGrams: 250, quantity: 1, customerNotes: null, extraSlugs: [] },
        ] };
    const placed = await placeOrder({ headers: customer.cookie, body });
    assert.equal(placed.status, 201);
    const { id, number } = placed.data.data;
    assert.equal((await read(id)).body.data.status, "PENDING");
    assert.equal((await orderAction("accept", id, { headers: admin.cookie })).status, 200);
    await prisma.address.delete({ where: { id: addressId } });
    await prisma.restaurantSettings.update({ where: { id: "restaurant" }, data: { isOpen: false } });
    const counts = async () => Promise.all([prisma.order.count(), prisma.orderEvent.count(), prisma.notification.count()]);
    const before = await counts();
    const { data } = (await read(id, customer.bearer)).body;
    const web = await getCustomerOrderByNumber(customer.id, String(number));
    assert.deepEqual(await counts(), before);
    assert.deepEqual(Object.keys(data).sort(), [
        "id","number","status","createdAt","updatedAt","deliveredAt","paymentMethod","paymentStatus","subtotal",
        "deliveryFee","total","deliveryAddress","items","statusHistory",
    ].sort());
    assert.deepEqual(data.deliveryAddress, {
        formattedAddress: "12 Test Street", buildingNumber: "12", floor: "3", apartment: null,
        landmark: null, deliveryNotes: "Call first", zoneName: "Test",
    });
    assert.deepEqual([data.status, data.statusHistory.map(e => e.status)], ["IN_PROGRESS", ["PENDING", "IN_PROGRESS"]]);
    assert.deepEqual([data.subtotal, data.deliveryFee, data.total], ["285.00", "20.00", "305.00"]);
    assert.equal(data.items.length, 2);
    const variant = data.items.find(item => item.variantNameEn === "Spicy");
    assert.deepEqual(Object.keys(variant).sort(), ["id","productNameAr","productNameEn","variantNameAr","variantNameEn",
        "weightGrams","quantity","customerNotes","unitPrice","lineTotal","extras"].sort());
    assert.deepEqual([variant.customerNotes, variant.quantity, variant.unitPrice, variant.lineTotal], ["No onions", 2, "60.00", "130.00"]);
    const [extra] = variant.extras;
    assert.deepEqual(Object.keys(extra).sort(), ["nameAr","nameEn","quantityPerItem","unitPrice"].sort());
    assert.deepEqual([extra.quantityPerItem, extra.unitPrice], [1, "5.00"]);
    const weighted = data.items.find(item => item.weightGrams === 250);
    assert.deepEqual([weighted.unitPrice, weighted.lineTotal], ["620.00", "155.00"]);
    assert.deepEqual([web.number, web.status, web.address, web.total, web.deliveryFee],
        [number, "IN_PROGRESS", "12 Test Street", 305, 20]);
    assert.equal(web.createdAt.toISOString(), data.createdAt);
    assert.deepEqual(web.items.map(item => item.lineTotal), data.items.map(item => Number(item.lineTotal)));
});

test("an unexpected database error returns a generic private response", async t => {
    t.mock.method(console, "error", () => {});
    // Only the in-memory test database is connected here.
    await prisma.$executeRaw`ALTER TABLE "OrderItem" RENAME TO "UnavailableOrderItem"`;
    try {
        assert.deepEqual(await read(order.id), { status: 500, body: { error: "Something went wrong" } });
    } finally {
        await prisma.$executeRaw`ALTER TABLE "UnavailableOrderItem" RENAME TO "OrderItem"`;
    }
});
