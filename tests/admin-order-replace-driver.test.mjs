import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import pg from "pg";
import { NextRequest } from "next/server.js";
import { addOrder, adminOrderDetails, adminOrders, driverOptions, notifications, orderAction, prisma, send, signUp } from "./helpers.mjs";
import { load, requestHeaders, stop } from "./setup.mjs";

const { OrderStatus } = await load("../generated/prisma/enums.ts");
const customerOrderRoute = await load("app/api/orders/[orderId]/route.ts");
const driverRoute = await load("app/api/admin/drivers/[driverId]/route.ts");
const historyRoute = await load("app/api/admin/drivers/[driverId]/history/route.ts");

const way = "OUT_FOR_DELIVERY";
const dispatched = "2026-06-27T12:00:00.000Z";

let admin, admin2, customer;
before(async () => {
    admin = await signUp({ role: "admin", name: "Maryam" });
    admin2 = await signUp({ role: "admin", name: "Salma" });
    customer = await signUp();
});
after(() => stop(prisma));

async function addDriver(data, isAvailable = true) {
    const user = await signUp({ role: "driver", name: "Karim", phoneNumber: "01033345678", ...data });
    const { number } = await prisma.driverProfile.create({ data: { userId: user.id, isAvailable } });
    return { ...user, number };
}

const attempt = (driver, attemptNumber, data) => ({
    attemptNumber, driverId: driver.id, assignedById: admin2.id, assignedAt: new Date(dispatched), ...data,
});
const event = (action, fromStatus, toStatus, createdAt) => ({ action, fromStatus, toStatus, createdAt: new Date(createdAt) });

// An order that is on the way with the given driver
async function addOnTheWay(driver, { status = way, attempts = [attempt(driver, 1)], customerId = customer.id } = {}) {
    const order = await addOrder(customerId, {
        status, updatedAt: new Date(dispatched), attempts: { create: attempts },
        events: { create: [event("CREATED", null, "PENDING", "2026-06-27T11:26:00Z"), event("ASSIGNED", "IN_PROGRESS", way, dispatched)] },
    });
    const active = await prisma.deliveryAttempt.findFirst({ where: { orderId: order.id }, orderBy: { attemptNumber: "desc" } });
    return { ...order, attemptId: active?.id ?? "none" };
}
// The usual start: a driver with an order, and another one who is free
async function setUp(options) {
    const [from, to] = [await addDriver({ name: "Old Driver", phoneNumber: "01011111111" }), await addDriver({ name: "New Driver", phoneNumber: "01022222222" })];
    return { from, to, order: await addOnTheWay(from, options) };
}

const bodyOf = (order, driver, more) => ({ driverId: driver.id, expectedAttemptId: order.attemptId, ...more });
const post = (order, driver, { more, ...options } = {}) =>
    orderAction("replace-driver", order.id, { headers: admin.cookie, body: bodyOf(order, driver, more), ...options });

// Everything a replacement could touch
const snapshot = async () => {
    const byId = { orderBy: { id: "asc" } };
    return JSON.parse(JSON.stringify(await Promise.all([
        prisma.order.findMany(byId), prisma.deliveryAttempt.findMany(byId), prisma.orderEvent.findMany(byId),
        prisma.notification.findMany(byId), prisma.user.findMany(byId), prisma.driverProfile.findMany({ orderBy: { userId: "asc" } }),
    ])));
};
const assertPrivate = ({ headers }) => assert.equal(headers.get("cache-control"), "private, no-store");
async function assertRefused(request, status, data) {
    const start = await snapshot();
    const result = await request();
    assert.deepEqual([result.status, result.data], [status, data]);
    assertPrivate(result);
    assert.deepEqual(await snapshot(), start);
}
async function assertConflict(request, code) {
    const start = await snapshot();
    const result = await request();
    assert.deepEqual([result.status, result.data.code, Object.keys(result.data)], [409, code, ["error", "code"]]);
    assertPrivate(result);
    assert.deepEqual(await snapshot(), start);
}
const invalid = [400, { error: "Invalid data" }];

const getCustomerOrder = async ({ id }, headers = customer.cookie) => {
    const request = new NextRequest(`http://localhost:3000/api/orders/${id}`, { headers });
    const response = await requestHeaders.run(request.headers, () => customerOrderRoute.GET(request, { params: Promise.resolve({ orderId: id }) }));
    return (await response.json()).data;
};
const getDriver = async ({ id }) => (await send(driverRoute, "GET", `/admin/drivers/${id}`, { headers: admin.cookie, params: { driverId: id } })).data.data;
const getHistory = async ({ id }) => (await send(historyRoute, "GET", `/admin/drivers/${id}/history`, { headers: admin.cookie, params: { driverId: id } })).data.data;

test("saves a withdrawn attempt, a new one, one event and three notifications, and nothing else", async () => {
    const { from, to, order } = await setUp();
    const old = await snapshot();
    const start = Date.now();
    const result = await post(order, to, { more: { reason: "  تعطلت العربية  " } });
    assert.equal(result.status, 200);
    assertPrivate(result);

    const { updatedAt, eventId, deliveryAttempt } = result.data.data;
    assert.ok(Date.parse(updatedAt) >= start && Date.parse(updatedAt) <= Date.now());
    assert.deepEqual(result.data, {
        success: true,
        data: {
            id: order.id, number: order.number, status: way, action: "REASSIGNED", eventId, updatedAt, previousDriverId: from.id,
            deliveryAttempt: {
                id: deliveryAttempt.id, attemptNumber: 2, status: "ASSIGNED", assignedAt: updatedAt,
                driver: { id: to.id, number: to.number, name: "New Driver", phone: "01022222222" },
            },
        },
    });

    const now = await snapshot();
    const added = (table) => now[table].filter(({ id }) => !old[table].some((row) => row.id === id));
    const nothing = { completedAt: null, failureReason: null, failureNote: null, resolution: null, resolutionNote: null, resolvedAt: null, resolvedById: null };
    // A delivery from before trips is replaced without one
    assert.deepEqual(added(1), [{ id: deliveryAttempt.id, orderId: order.id, driverId: to.id, attemptNumber: 2, status: "ASSIGNED", assignedById: admin.id, assignedAt: updatedAt, tripId: null, ...nothing }]);
    assert.deepEqual(added(2), [{ id: eventId, orderId: order.id, actorId: admin.id, action: "REASSIGNED", fromStatus: way, toStatus: way, reason: "تعطلت العربية", createdAt: updatedAt }]);
    assert.deepEqual(
        added(3).map(({ recipientId, type, eventId: event, readAt }) => [recipientId, type, event, readAt]).sort(),
        [[from.id, "ASSIGNMENT_CANCELLED", eventId, null], [to.id, "DRIVER_ASSIGNED", eventId, null], [customer.id, "ASSIGNMENT_UPDATED", eventId, null]].sort(),
    );

    // The old attempt keeps who had it, since when and its number. Drivers' own switches stay
    const wanted = structuredClone(old);
    Object.assign(wanted[0].find(({ id }) => id === order.id), { updatedAt });
    Object.assign(wanted[1].find(({ id }) => id === order.attemptId), { status: "CANCELLED", completedAt: updatedAt });
    for (const table of [1, 2, 3]) {
        const ids = added(table).map(({ id }) => id);
        now[table] = now[table].filter(({ id }) => !ids.includes(id));
    }
    assert.deepEqual(now, wanted);
});

test("the reason can be left out or empty, and has the same limits as other reasons", async () => {
    for (const more of [{}, { reason: "" }, { reason: "   " }, { reason: "a".repeat(500) }]) {
        const { to, order } = await setUp();
        const { status, data } = await post(order, to, { more });
        assert.equal(status, 200);
        const saved = await prisma.orderEvent.findUnique({ where: { id: data.data.eventId } });
        assert.equal(saved.reason, more.reason?.trim() || null);
    }
    const { to, order } = await setUp();
    for (const reason of ["a".repeat(501), "a\0b", "\ud800", null, 5, ["x"]]) await assertRefused(() => post(order, to, { more: { reason } }), ...invalid);
});

test("the next number follows the highest one, not the number of attempts", async () => {
    const from = await addDriver();
    const order = await addOnTheWay(from, {
        attempts: [attempt(from, 2, { status: "CANCELLED" }), attempt(from, 7), attempt(from, 4, { status: "CANCELLED" })],
    });
    const { data } = await post(order, await addDriver());
    assert.equal(data.data.deliveryAttempt.attemptNumber, 8);
});

test("the admin pages and both drivers' numbers show it", async () => {
    const { from, to, order } = await setUp();
    const { data: { data: saved } } = await post(order, to, { more: { reason: "Flat tyre" } });
    const headers = admin.cookie;

    const { data: { data } } = await adminOrderDetails(order.id, { headers });
    assert.deepEqual([data.status, data.driver], [way, { ...saved.deliveryAttempt.driver, attemptStatus: "ASSIGNED" }]);
    assert.deepEqual(data.deliveryAttempts.map(({ attemptNumber, status, driver }) => [attemptNumber, status, driver.id]), [[1, "CANCELLED", from.id], [2, "ASSIGNED", to.id]]);
    assert.deepEqual(data.events.at(-1), { id: saved.eventId, action: "REASSIGNED", fromStatus: way, toStatus: way, reason: "Flat tyre", createdAt: saved.updatedAt, actor: { id: admin.id, name: "Maryam" } });

    const { data: list } = await adminOrders(`?driverId=${to.id}&status=${way}`, { headers });
    assert.deepEqual(list.data.map((row) => row.id), [order.id]);

    for (const [driver, activeCount, withdrawnCount, attemptStatus] of [[from, 0, 1, "CANCELLED"], [to, 1, 0, "ASSIGNED"]]) {
        const details = await getDriver(driver);
        assert.deepEqual([details.activeCount, details.withdrawnCount, details.failedCount, details.isAvailable], [activeCount, withdrawnCount, 0, true]);
        assert.deepEqual((await getHistory(driver)).map((row) => row.attemptStatus), [attemptStatus]);
    }

    const { data: options } = await driverOptions(order.id, "?limit=100", { headers });
    const availability = (driver) => options.data.find(({ id }) => id === driver.id).availability;
    assert.deepEqual([availability(from), availability(to)], ["AVAILABLE", "BUSY"]);
});

test("the customer sees the new driver only, no failure, and never the reason", async () => {
    const own = await signUp();
    const { to, order } = await setUp({ customerId: own.id });
    const before = await getCustomerOrder(order, own.cookie);
    assert.deepEqual(before.driver, { name: "Old Driver", phone: "01011111111" });

    assert.equal((await post(order, to, { more: { reason: "Secret accident" } })).status, 200);
    const data = await getCustomerOrder(order, own.cookie);
    assert.deepEqual([data.status, data.driver, data.currentDriver], [way, { name: "New Driver", phone: "01022222222" }, { name: "New Driver", phoneNumber: "01022222222" }]);
    // The same answer shape as before, and the same history
    assert.deepEqual(Object.keys(data).sort(), Object.keys(before).sort());
    assert.deepEqual(data.statusHistory, before.statusHistory);
    assert.equal(data.stateDetails, undefined);

    const { data: feed } = await notifications("GET", "", { headers: own.cookie });
    assert.deepEqual(feed.notifications.map(({ type, orderNumber }) => [type, orderNumber]), [["ASSIGNMENT_UPDATED", order.number]]);
    for (const answer of [data, feed]) {
        const text = JSON.stringify(answer);
        for (const secret of ["Secret accident", "Old Driver", "01011111111"]) assert.ok(!text.includes(secret), secret);
    }
});

test("an order that was tried again stays that way", async () => {
    const from = await addDriver();
    const order = await addOnTheWay(from, {
        attempts: [attempt(from, 1, { status: "FAILED", failureReason: "NO_ANSWER", resolution: "REASSIGNED", resolvedAt: new Date(dispatched), resolvedById: admin.id }), attempt(from, 2)],
    });
    const before = await getCustomerOrder(order);
    assert.equal((await post(order, await addDriver())).status, 200);
    assert.deepEqual((await getCustomerOrder(order)).stateDetails, before.stateDetails);
});

test("every status but on the way is refused", async () => {
    for (const status of Object.values(OrderStatus).filter((status) => status !== way)) {
        const { to, order } = await setUp({ status });
        await assertConflict(() => post(order, to), "INVALID_ORDER_TRANSITION");
    }
});

test("an order needs exactly one active attempt, and the one the admin saw", async () => {
    const { from, to, order } = await setUp();
    for (const attemptId of ["missing", (await setUp()).order.attemptId]) {
        await assertConflict(() => post({ ...order, attemptId }, to), "DELIVERY_ATTEMPT_CHANGED");
    }

    for (const attempts of [[], [attempt(from, 1, { status: "CANCELLED" })]]) {
        const broken = await addOnTheWay(from, { attempts });
        await assertConflict(() => post(broken, to), "ORDER_STATE_CONFLICT");
    }

    // After a replacement, the screen from before it is too old
    assert.equal((await post(order, to)).status, 200);
    const another = await addDriver();
    await assertConflict(() => post(order, another), "DELIVERY_ATTEMPT_CHANGED");
    await assertConflict(() => post(order, from), "DELIVERY_ATTEMPT_CHANGED");
});

test("the database never lets an order have two active attempts", async () => {
    const { order } = await setUp();
    // Its own number, so only the one-active-per-order index can refuse it
    const second = { orderId: order.id, ...attempt(await addDriver(), 2, { status: "ASSIGNED" }) };
    await assert.rejects(prisma.deliveryAttempt.create({ data: second }), { code: "P2002" });
    assert.equal(await prisma.deliveryAttempt.count({ where: { orderId: order.id } }), 1);
});

test("the driver who has the order can't replace themselves", async () => {
    const { from, order } = await setUp();
    await assertConflict(() => post(order, from), "DRIVER_ALREADY_ASSIGNED");
});

test("only a free driver who still works here can take over", async () => {
    const { order } = await setUp();
    const busy = await addDriver();
    await addOnTheWay(busy);
    const refused = [[busy, "DRIVER_BUSY"], [await addDriver({}, false), "DRIVER_UNAVAILABLE"]];
    for (const data of [{ role: "user" }, { role: "admin" }, { archivedAt: new Date() }, { banned: true }, { banned: true, banExpires: new Date(Date.now() + 60_000) }]) {
        refused.push([await addDriver(data), "DRIVER_NOT_ELIGIBLE"]);
    }
    for (const [driver, code] of refused) await assertConflict(() => post(order, driver), code);
    for (const { id } of [await signUp({ role: "driver" }), customer, { id: "missing" }]) await assertRefused(() => post(order, { id }), 404, { error: "Driver not found" });
});

test("the driver who is leaving doesn't have to be fit for new orders", async () => {
    for (const [data, isAvailable] of [[{}, false], [{ banned: true }, true], [{ archivedAt: new Date() }, true], [{ role: "user" }, true]]) {
        const from = await addDriver(data, isAvailable);
        const order = await addOnTheWay(from);
        assert.equal((await post(order, await addDriver())).status, 200);
    }
});

test("only an active admin gets in, before anything else is looked at", async () => {
    const { to, order } = await setUp();
    const refuse = async (headers, status, data) => {
        for (const [target, options] of [[order, {}], [{ ...order, id: "missing" }, {}], [{ ...order, id: "bad id" }, {}], [order, { body: undefined, text: "{broken" }]]) {
            await assertRefused(() => post(target, to, { ...options, headers }), status, data);
        }
    };
    const { cookie, origin } = admin.cookie;
    for (const headers of [{}, { authorization: "Bearer made-up" }, { cookie, origin, authorization: "Bearer made.up" }]) await refuse(headers, 401, { error: "Unauthorized" });
    for (const data of [{}, { role: "driver" }, { role: "admin", banned: true }, { role: "admin", archivedAt: new Date() }]) {
        const user = await signUp(data);
        for (const headers of [user.cookie, user.bearer, { ...admin.cookie, ...user.bearer }]) await refuse(headers, 403, { error: "Forbidden" });
    }
    for (const headers of [{ cookie }, { cookie, origin: "https://evil.example" }]) await refuse(headers, 403, { error: "Forbidden" });

    const { status, data } = await post(order, to, { headers: admin.bearer });
    assert.equal(status, 200);
    assert.equal((await prisma.deliveryAttempt.findUnique({ where: { id: data.data.deliveryAttempt.id } })).assignedById, admin.id);
});

test("bad ids, bodies and extra fields are refused", async () => {
    const { to, order } = await setUp();
    const body = bodyOf(order, to);
    for (const id of ["", " ", "a b", "a\0b", "../orders", "a".repeat(101)]) await assertRefused(() => post({ ...order, id }, to), ...invalid);
    await assertRefused(() => post({ ...order, id: "missing" }, to), 404, { error: "Order not found" });
    for (const field of Object.keys(body)) {
        for (const value of [undefined, null, "", " ", "a b", 5, ["x"], "a".repeat(101)]) await assertRefused(() => post(order, to, { body: { ...body, [field]: value } }), ...invalid);
    }
    for (const extra of [{ adminId: admin2.id }, { previousDriverId: to.id }, { status: "DELIVERED" }, { attemptNumber: 9 }, { other: null }]) {
        await assertRefused(() => post(order, to, { body: { ...body, ...extra } }), ...invalid);
    }
    const plain = { ...admin.cookie, "content-type": "text/plain" };
    await assertRefused(() => post(order, to, { body: undefined, text: JSON.stringify(body), headers: plain }), 415, { error: "Only JSON is supported" });
});

test("a failed save rolls everything back, so the order never loses its driver", async (t) => {
    t.mock.method(console, "error", () => {});
    const { to, order } = await setUp();
    const refused = () => assertRefused(() => post(order, to), 500, { error: "Something went wrong" });
    // Fails after the old attempt was already withdrawn
    await prisma.$executeRaw`ALTER TABLE "DeliveryAttempt" ADD CONSTRAINT "broken" CHECK ("status" <> 'ASSIGNED') NOT VALID`;
    await refused();
    await prisma.$executeRaw`ALTER TABLE "DeliveryAttempt" DROP CONSTRAINT "broken"`;
    await prisma.$executeRaw`ALTER TABLE "OrderEvent" ADD CONSTRAINT "broken" CHECK (false) NOT VALID`;
    await refused();
    await prisma.$executeRaw`ALTER TABLE "OrderEvent" DROP CONSTRAINT "broken"`;
    // The notifications are the very last thing saved
    await prisma.$executeRaw`ALTER TABLE "Notification" ADD CONSTRAINT "broken" CHECK ("type" <> 'ASSIGNMENT_UPDATED') NOT VALID`;
    await refused();
    await prisma.$executeRaw`ALTER TABLE "Notification" DROP CONSTRAINT "broken"`;
    assert.equal((await post(order, to)).status, 200);
});

test("a conflict while waiting for the driver is a 409", async (t) => {
    const { to, order } = await setUp();
    const { query } = pg.Client.prototype;
    for (const code of ["40P01", "40001"]) {
        // Only the query that locks the driver
        const mock = t.mock.method(pg.Client.prototype, "query", function (config, ...rest) {
            if (!config.text?.includes("FOR UPDATE OF d")) return query.call(this, config, ...rest);
            return Promise.reject(Object.assign(new Error("secret detail"), { code, severity: "ERROR" }));
        });
        await assertConflict(() => post(order, to), "ORDER_STATE_CONFLICT");
        mock.mock.restore();
    }
    assert.equal((await post(order, to)).status, 200);
});

// The test database takes one transaction at a time, so these can't prove what two at once would do
test("two at once for one order, or for one new driver: only one wins", async () => {
    const active = (where) => prisma.deliveryAttempt.count({ where: { ...where, status: "ASSIGNED" } });
    for (let i = 0; i < 4; i++) {
        const { to, order } = await setUp();
        const sameOrder = await Promise.all([post(order, to), post(order, await addDriver(), { headers: admin2.cookie })]);
        assert.deepEqual(sameOrder.map(({ status }) => status).sort(), [200, 409]);
        assert.equal(await active({ orderId: order.id }), 1);

        const driver = await addDriver();
        const [first, second] = [(await setUp()).order, (await setUp()).order];
        const sameDriver = await Promise.all([post(first, driver), post(second, driver, { headers: admin2.cookie })]);
        assert.deepEqual(sameDriver.map(({ status, data }) => data.code ?? status).sort(), [200, "DRIVER_BUSY"]);
        assert.equal(await active({ driverId: driver.id }), 1);
        // The one that lost keeps its driver
        for (const { id } of [first, second]) assert.equal(await active({ orderId: id }), 1);
    }
});

test("trying again after a failed delivery still works after a replacement", async () => {
    const { to, order } = await setUp();
    const { data } = await post(order, to);
    const { id } = data.data.deliveryAttempt;
    await prisma.deliveryAttempt.update({ where: { id }, data: { status: "FAILED", failureReason: "NO_ANSWER", completedAt: new Date() } });
    await prisma.order.update({ where: { id: order.id }, data: { status: "FAILED_DELIVERY" } });
    const another = await addDriver();
    await assertConflict(() => post({ ...order, attemptId: id }, another), "INVALID_ORDER_TRANSITION");

    const result = await orderAction("reassign", order.id, { headers: admin.cookie, body: { driverId: to.id, expectedAttemptId: id } });
    assert.deepEqual([result.status, result.data.data.deliveryAttempt.attemptNumber], [200, 3]);
    const attempts = await prisma.deliveryAttempt.findMany({ where: { orderId: order.id }, orderBy: { attemptNumber: "asc" } });
    assert.deepEqual(attempts.map(({ status, resolution }) => [status, resolution]), [["CANCELLED", null], ["FAILED", "REASSIGNED"], ["ASSIGNED", null]]);
});
