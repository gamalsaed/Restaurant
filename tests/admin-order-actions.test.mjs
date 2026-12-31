import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { addOrder, adminOrderDetails, adminOrders, notifications, orderAction, prisma, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const { OrderStatus } = await load("../generated/prisma/enums.ts");

const rules = {
    accept: { from: "PENDING", to: "IN_PROGRESS", action: "ACCEPTED", type: "ORDER_ACCEPTED" },
    reject: { from: "PENDING", to: "REJECTED", action: "REJECTED", type: "ORDER_REJECTED", reason: "نفاد صنف أساسي" },
    cancel: { from: "IN_PROGRESS", to: "CANCELLED", action: "CANCELLED", type: "ORDER_CANCELLED", reason: "The customer asked to cancel" },
    "close-failure": { from: "FAILED_DELIVERY", to: "FAILED_DELIVERY", action: "FAILURE_CLOSED", type: "DELIVERY_REVIEW_CLOSED", reason: "تعذّر التواصل بعد المراجعة" },
};
const names = Object.keys(rules);
const withReason = names.filter((name) => rules[name].reason);
const bodyOf = (name) => rules[name].reason && { reason: rules[name].reason };

let admin, admin2, customer, driver, driver2;
before(async () => {
    admin = await signUp({ role: "admin", name: "Maryam" });
    admin2 = await signUp({ role: "admin", name: "Salma" });
    customer = await signUp();
    driver = await signUp({ role: "driver" });
    driver2 = await signUp({ role: "driver" });
    await prisma.driverProfile.createMany({ data: [{ userId: driver.id }, { userId: driver2.id }] });
});
after(() => stop(prisma));

const failed = { status: "FAILED", completedAt: new Date("2026-06-27T12:06:00Z"), failureReason: "NO_ANSWER", failureNote: "No reply" };
const attempt = (attemptNumber, data) => ({ attemptNumber, driverId: driver.id, assignedById: admin.id, ...data });

// An order with everything an action must leave alone
const addFor = (status, attempts = status === "FAILED_DELIVERY" ? [attempt(1, failed)] : [], data = {}) =>
    addOrder(customer.id, {
        status, subtotal: "130", deliveryFee: "34", total: "164", updatedAt: new Date("2026-06-27T12:00:00Z"),
        deliveryAddress: { create: { formattedAddress: "المعادي، شارع ٩", latitude: 29.96, longitude: 31.25 } },
        items: {
            create: {
                productNameAr: "سندوتش كبدة", categoryNameAr: "سندوتشات", quantity: 2, unitPrice: 60, lineTotal: 130,
                extras: { create: { nameAr: "طحينة", unitPrice: 5 } },
            },
        },
        attempts: { create: attempts },
        events: { create: { action: "CREATED", toStatus: "PENDING", actorId: customer.id, createdAt: new Date("2026-06-27T11:26:00Z") } },
        ...data,
    });

const post = (name, id, options = {}) => orderAction(name, id, { headers: admin.cookie, body: bodyOf(name), ...options });

// The whole database apart from sessions, which signing in changes
const snapshot = async () => {
    const byId = { orderBy: { id: "asc" } };
    return JSON.parse(JSON.stringify(await Promise.all([
        prisma.order.findMany(byId), prisma.orderAddress.findMany({ orderBy: { orderId: "asc" } }), prisma.orderItem.findMany(byId),
        prisma.orderItemExtra.findMany(byId), prisma.deliveryAttempt.findMany(byId), prisma.orderEvent.findMany(byId),
        prisma.notification.findMany(byId), prisma.user.findMany(byId), prisma.driverProfile.findMany({ orderBy: { userId: "asc" } }),
    ])));
};
const newRows = (now, old) => now.filter(({ id }) => !old.some((row) => row.id === id));

const assertPrivate = ({ headers }) => assert.equal(headers.get("cache-control"), "private, no-store");
async function assertRefused(request, status, data) {
    const start = await snapshot();
    const result = await request();
    assert.deepEqual([result.status, result.data], [status, data]);
    assertPrivate(result);
    assert.deepEqual(await snapshot(), start);
}
const assertConflict = async (request, code) => {
    const start = await snapshot();
    const result = await request();
    assert.deepEqual([result.status, result.data.code, Object.keys(result.data)], [409, code, ["error", "code"]]);
    assertPrivate(result);
    assert.deepEqual(await snapshot(), start);
};
const unauthorized = [401, { error: "Unauthorized" }];
const forbidden = [403, { error: "Forbidden" }];
const invalid = [400, { error: "Invalid data" }];

for (const name of names) {
    const { from, to, action, type, reason = null } = rules[name];

    test(`${name}: saves the status, one event and its notification, and nothing else`, async () => {
        const order = await addFor(from);
        const old = await snapshot();
        const start = Date.now();
        const result = await post(name, order.id);
        assert.equal(result.status, 200);
        assertPrivate(result);

        const now = await snapshot();
        const [event, ...otherEvents] = newRows(now[5], old[5]);
        const { updatedAt } = result.data.data;
        assert.ok(Date.parse(updatedAt) >= start && Date.parse(updatedAt) <= Date.now());
        assert.deepEqual(otherEvents, []);
        assert.deepEqual(event, { id: event.id, orderId: order.id, actorId: admin.id, action, fromStatus: from, toStatus: to, reason, createdAt: updatedAt });

        const expected = { id: order.id, number: order.number, status: to, action, eventId: event.id, updatedAt };
        const closed = { resolution: "CLOSED", resolutionNote: reason, resolvedAt: updatedAt };
        const isClosing = name === "close-failure";
        if (isClosing) {
            const { id, attemptNumber } = old[4].find(({ orderId }) => orderId === order.id);
            expected.deliveryAttempt = { id, attemptNumber, ...closed };
        }
        assert.deepEqual(result.data, { success: true, data: expected });

        const sent = newRows(now[6], old[6]);
        assert.deepEqual(sent, type ? [{ id: sent[0]?.id, recipientId: customer.id, eventId: event.id, comboEventId: null, type, readAt: null, createdAt: sent[0]?.createdAt }] : []);

        // Everything else is exactly as before, prices, payment and old events included
        const wanted = structuredClone(old);
        Object.assign(wanted[0].find(({ id }) => id === order.id), { status: to, updatedAt });
        if (isClosing) Object.assign(wanted[4].find(({ orderId }) => orderId === order.id), { ...closed, resolvedById: admin.id });
        now[5] = now[5].filter(({ id }) => id !== event.id);
        now[6] = now[6].filter(({ id }) => id !== sent[0]?.id);
        assert.deepEqual(now, wanted);
    });

    test(`${name}: the list and the details show the change right away`, async () => {
        const order = await addFor(from);
        const { data: { data: saved } } = await post(name, order.id);
        const headers = admin.cookie;
        const { data: { data } } = await adminOrderDetails(order.id, { headers });
        assert.deepEqual([data.status, data.updatedAt, data.events.length], [to, saved.updatedAt, 2]);
        assert.deepEqual(data.events[1], { id: saved.eventId, action, fromStatus: from, toStatus: to, reason, createdAt: saved.updatedAt, actor: { id: admin.id, name: "Maryam" } });
        if (name === "close-failure") {
            const { resolution, resolutionNote, resolvedAt, resolvedBy } = data.deliveryAttempts[0];
            assert.deepEqual([resolution, resolutionNote, resolvedAt, resolvedBy], ["CLOSED", reason, saved.updatedAt, { id: admin.id, name: "Maryam" }]);
        }
        const { data: list } = await adminOrders(`?search=%23${order.number}&status=${to}`, { headers });
        assert.deepEqual(list.data.map(({ id, status, total }) => [id, status, total]), [[order.id, to, "164.00"]]);
    });

    test(`${name}: every other status is refused`, async () => {
        for (const status of Object.values(OrderStatus).filter((status) => status !== from)) {
            const { id } = await addFor(status);
            await assertConflict(() => post(name, id), "INVALID_ORDER_TRANSITION");
        }
    });

    test(`${name}: only an active admin gets in, before the order or the body is looked at`, async () => {
        const { id } = await addFor(from);
        const requests = [() => ({ id }), () => ({ id: "missing" }), () => ({ id: "bad id" }), () => ({ id, text: "{broken" })];
        const refuse = async (headers, answer) => {
            for (const request of requests) {
                const { id: orderId, ...options } = request();
                await assertRefused(() => post(name, orderId, { ...options, headers }), ...answer);
            }
        };
        for (const headers of [{}, { authorization: "Bearer made-up" }, { cookie: "better-auth.session_token=made-up", origin: "http://localhost:3000" }]) await refuse(headers, unauthorized);
        for (const data of [{}, { role: "driver" }, { role: "admin", banned: true }, { role: "admin", archivedAt: new Date() }]) {
            const user = await signUp(data);
            await refuse(user.cookie, forbidden);
            await refuse(user.bearer, forbidden);
        }
        // Not even their own order, or by asking to be someone else
        const headers = { ...customer.bearer, role: "admin", "x-user-id": admin.id };
        await assertRefused(() => post(name, id, { headers }), ...forbidden);
    });

    test(`${name}: works with the cookie and a Bearer token`, async () => {
        const other = await signUp({ role: "admin" });
        // A mobile app sends no origin, and some keep the cookie too
        const { cookie } = other.cookie;
        for (const headers of [other.cookie, other.bearer, { ...other.bearer, cookie }]) {
            const { id } = await addFor(from);
            const { status, data } = await post(name, id, { headers });
            assert.equal(status, 200);
            const event = await prisma.orderEvent.findUnique({ where: { id: data.data.eventId } });
            assert.equal(event.actorId, other.id);
        }
    });

    test(`${name}: another site can't use the admin's cookie`, async () => {
        const { id } = await addFor(from);
        const { cookie } = admin.cookie;
        const origins = ["https://evil.example", "http://localhost:3000.evil.example", "http://localhost:3001", "https://localhost:3000", "null", ""];
        for (const headers of [{ cookie }, { cookie, authorization: "Basic eDp5" }, ...origins.map((origin) => ({ cookie, origin }))]) {
            await assertRefused(() => post(name, id, { headers }), ...forbidden);
        }
    });

    test(`${name}: a bad Bearer token never falls back to the cookie`, async () => {
        const { id } = await addFor(from);
        const { cookie, origin } = admin.cookie;
        const expired = await signUp({ role: "admin" });
        await prisma.session.updateMany({ where: { userId: expired.id }, data: { expiresAt: new Date(0) } });
        const token = admin.bearer.authorization.slice(7);
        const tokens = ["Bearer made-up", "Bearer made.up", `Bearer ${admin.rawToken}`, `Bearer ${token.slice(0, -5)}AAAA=`, "Bearer", "bearer x", "BEARER x", `Bearer x, Bearer ${token}`, expired.bearer.authorization];
        for (const authorization of tokens) {
            // Not even from our own site
            for (const from of [{}, { origin: "https://evil.example" }, { origin }]) {
                await assertRefused(() => post(name, id, { headers: { cookie, authorization, ...from } }), ...unauthorized);
            }
            await assertRefused(() => post(name, id, { headers: { authorization } }), ...unauthorized);
        }
        await assertRefused(() => post(name, id, { headers: expired.cookie }), ...unauthorized);
        // It isn't a Bearer token, so this is a cookie request and needs the origin
        await assertRefused(() => post(name, id, { headers: { cookie, authorization: `Basic ${token}` } }), ...forbidden);
        assert.equal((await post(name, id, { headers: { cookie, origin, authorization: "Basic eDp5" } })).status, 200);
    });

    test(`${name}: with two accounts in one request, only the Bearer one counts`, async () => {
        const { id } = await addFor(from);
        const banned = await signUp({ role: "admin", banned: true });
        const archived = await signUp({ role: "admin", archivedAt: new Date() });
        for (const { bearer } of [customer, driver, banned, archived]) {
            await assertRefused(() => post(name, id, { headers: { ...admin.cookie, ...bearer } }), ...forbidden);
        }
        for (const { cookie } of [customer, banned, admin2]) {
            const order = await addFor(from);
            // No origin: the token alone is enough
            const { status, data } = await post(name, order.id, { headers: { cookie: cookie.cookie, ...admin.bearer } });
            assert.equal(status, 200);
            assert.equal((await prisma.orderEvent.findUnique({ where: { id: data.data.eventId } })).actorId, admin.id);
        }
    });

    test(`${name}: bad ids give a 400 and unknown ones a 404`, async () => {
        const { number } = await addFor(from);
        for (const id of ["", " ", "a b", "a\0b", "../orders", "طلب", "a".repeat(101)]) await assertRefused(() => post(name, id), ...invalid);
        for (const id of ["missing", String(number)]) await assertRefused(() => post(name, id), 404, { error: "Order not found" });
    });

    test(`${name}: broken, extra or non-JSON input is refused`, async () => {
        const { id } = await addFor(from);
        const type = (value) => ({ ...admin.cookie, "content-type": value });
        const json = type("application/json");
        for (const text of ["{", " ", "null", "[]", "1", '"text"', "{}{}", "undefined"]) await assertRefused(() => post(name, id, { text, headers: json }), ...invalid);
        for (const extra of [
            { status: "DELIVERED" }, { fromStatus: from }, { toStatus: "DELIVERED" }, { paymentStatus: "COLLECTED" }, { actorId: admin2.id }, { adminId: admin2.id },
            { userId: admin2.id }, { customerId: admin.id }, { role: "admin" }, { resolvedById: admin2.id }, { updatedAt: "2020-01-01" }, { other: null },
        ]) await assertRefused(() => post(name, id, { body: { ...bodyOf(name), ...extra } }), ...invalid);
        for (const value of ["text/plain", "application/x-www-form-urlencoded", "multipart/form-data; boundary=x", "application/jsonx"]) {
            await assertRefused(() => post(name, id, { text: JSON.stringify(bodyOf(name) ?? {}), headers: type(value) }), 415, { error: "Only JSON is supported" });
        }
        assert.equal((await post(name, id, { text: JSON.stringify(bodyOf(name) ?? {}), headers: type("Application/JSON; charset=utf-8") })).status, 200);
    });

    test(`${name}: a failed save rolls everything back`, async (t) => {
        t.mock.method(console, "error", () => {});
        const { id } = await addFor(from);
        // The tables really refuse the row, so this is the database's own rollback
        await prisma.$executeRaw`ALTER TABLE "OrderEvent" ADD CONSTRAINT "broken" CHECK (false) NOT VALID`;
        await assertRefused(() => post(name, id), 500, { error: "Something went wrong" });
        await prisma.$executeRaw`ALTER TABLE "OrderEvent" DROP CONSTRAINT "broken"`;
        if (type) {
            await prisma.$executeRaw`ALTER TABLE "Notification" ADD CONSTRAINT "broken" CHECK (false) NOT VALID`;
            await assertRefused(() => post(name, id), 500, { error: "Something went wrong" });
            await prisma.$executeRaw`ALTER TABLE "Notification" DROP CONSTRAINT "broken"`;
        }
        // Nothing is left locked or half done
        assert.equal((await post(name, id)).status, 200);
    });

    test(`${name}: a conflict reported by the database is a 409 too`, async () => {
        const { id } = await addFor(from);
        const conflicts = [
            prisma.$executeRaw`CREATE OR REPLACE FUNCTION conflict() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'secret detail' USING ERRCODE = 'serialization_failure'; END $$ LANGUAGE plpgsql`,
            prisma.$executeRaw`CREATE OR REPLACE FUNCTION conflict() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'secret detail' USING ERRCODE = 'deadlock_detected'; END $$ LANGUAGE plpgsql`,
        ];
        // Prisma sends a query only when it's awaited
        for (const createConflict of conflicts) {
            await createConflict;
            await prisma.$executeRaw`CREATE TRIGGER conflict BEFORE INSERT ON "OrderEvent" FOR EACH ROW EXECUTE FUNCTION conflict()`;
            await assertConflict(() => post(name, id), "ORDER_STATE_CONFLICT");
            await prisma.$executeRaw`DROP TRIGGER conflict ON "OrderEvent"`;
        }
    });

    test(`${name}: an order a driver still has is refused`, async () => {
        const { id } = await addFor(from, [attempt(1)]);
        await assertConflict(() => post(name, id), "ORDER_STATE_CONFLICT");
    });
}

test("accept: works with no body and with {}", async () => {
    for (const options of [{}, { body: {} }, { text: "" }]) assert.equal((await post("accept", (await addFor("PENDING")).id, options)).status, 200);
    const { id } = await addFor("PENDING");
    await assertRefused(() => post("accept", id, { body: { reason: "why" } }), ...invalid);
});

test("the reason is required, trimmed and up to 500 characters", async () => {
    for (const name of withReason) {
        const { from } = rules[name];
        const { id } = await addFor(from);
        await assertRefused(() => post(name, id, { body: undefined }), ...invalid);
        for (const reason of [undefined, null, "", "   ", "\n\t\u00a0", 5, true, ["a"], { a: 1 }, "a".repeat(501), "a\0b", "half \ud83d emoji"]) {
            await assertRefused(() => post(name, id, { body: { reason } }), ...invalid);
        }
        for (const [reason, saved] of [["  نفاد الصنف  ", "نفاد الصنف"], ["\nOut of stock 🍔\n", "Out of stock 🍔"], [` ${"ا".repeat(500)} `, "ا".repeat(500)], ["'; DROP TABLE \"Order\"; --", "'; DROP TABLE \"Order\"; --"]]) {
            const order = await addFor(from);
            const { status, data } = await post(name, order.id, { body: { reason } });
            assert.equal(status, 200);
            assert.equal((await prisma.orderEvent.findUnique({ where: { id: data.data.eventId } })).reason, saved);
        }
    }
});

test("only the latest attempt's open failure can be closed", async () => {
    const resolved = (resolution) => ({ ...failed, resolution, resolvedAt: new Date(), resolvedById: admin.id });
    const check = async (attempts, code) => {
        const { id } = await addFor("FAILED_DELIVERY", attempts);
        await assertConflict(() => post("close-failure", id), code);
    };
    await check([], "DELIVERY_FAILURE_NOT_FOUND");
    await check([attempt(1, resolved("CLOSED"))], "DELIVERY_FAILURE_ALREADY_RESOLVED");
    await check([attempt(1, resolved("REASSIGNED"))], "DELIVERY_FAILURE_ALREADY_RESOLVED");
    // A newer attempt that isn't a failure hides the old one
    for (const status of ["CANCELLED", "DELIVERED"]) await check([attempt(1, failed), attempt(2, { status })], "DELIVERY_FAILURE_NOT_FOUND");
    await check([attempt(1, failed), attempt(2, { driverId: driver2.id })], "ORDER_STATE_CONFLICT");
    await check([attempt(1, failed), attempt(2, resolved("CLOSED"))], "DELIVERY_FAILURE_ALREADY_RESOLVED");

    // Saved newest first, so the row order can't give the right one by luck
    const { id } = await addFor("FAILED_DELIVERY", [attempt(10, failed), attempt(2, resolved("REASSIGNED")), attempt(1, resolved("REASSIGNED"))]);
    const old = await prisma.deliveryAttempt.findMany({ where: { orderId: id, attemptNumber: { lt: 10 } }, orderBy: { attemptNumber: "asc" } });
    const { data } = await post("close-failure", id);
    assert.equal(data.data.deliveryAttempt.attemptNumber, 10);
    assert.deepEqual(await prisma.deliveryAttempt.findMany({ where: { orderId: id, attemptNumber: { lt: 10 } }, orderBy: { attemptNumber: "asc" } }), old);
    await assertConflict(() => post("close-failure", id), "DELIVERY_FAILURE_ALREADY_RESOLVED");
});

test("an attempt the restaurant withdrew doesn't stop a cancellation", async () => {
    const { id } = await addFor("IN_PROGRESS", [attempt(1, { status: "CANCELLED" })]);
    assert.equal((await post("cancel", id)).status, 200);
});

test("the customer sees their notification, and nobody else gets one", async () => {
    const own = await signUp();
    const read = async (user) => (await notifications("GET", "", { headers: user.cookie })).data.notifications.map(({ type }) => type);
    for (const [name, wanted] of [["accept", ["ORDER_ACCEPTED"]], ["cancel", ["ORDER_CANCELLED", "ORDER_ACCEPTED"]]]) {
        own.order ??= await addFor("PENDING", [], { customerId: own.id });
        assert.equal((await post(name, own.order.id)).status, 200);
        assert.deepEqual(await read(own), wanted);
    }
    const failedOrder = await addFor("FAILED_DELIVERY", undefined, { customerId: own.id });
    assert.equal((await post("close-failure", failedOrder.id)).status, 200);
    assert.deepEqual(await read(own), ["DELIVERY_REVIEW_CLOSED", "ORDER_CANCELLED", "ORDER_ACCEPTED"]);
    assert.equal(await prisma.notification.count({ where: { event: { order: { customerId: own.id } }, recipientId: { not: own.id } } }), 0);
});

// The test database takes one transaction at a time, so these can't prove what two at once would do
for (const [first, second] of [["accept", "accept"], ["accept", "reject"], ["reject", "reject"], ["cancel", "cancel"], ["close-failure", "close-failure"]]) {
    test(`two admins at once, ${first} and ${second}: only one wins`, async () => {
        for (let i = 0; i < 5; i++) {
            const { id } = await addFor(rules[first].from);
            const results = await Promise.all([post(first, id), post(second, id, { headers: admin2.cookie })]);
            assert.deepEqual(results.map(({ status }) => status).sort(), [200, 409]);

            const won = results.findIndex(({ status }) => status === 200);
            const { to, action, type } = rules[[first, second][won]];
            const order = await prisma.order.findUnique({ where: { id }, include: { attempts: true, events: { where: { action: { not: "CREATED" } }, include: { notifications: true } } } });
            assert.equal(order.status, to);
            assert.deepEqual(order.events.map((event) => [event.action, event.actorId]), [[action, [admin, admin2][won].id]]);
            assert.deepEqual(order.events[0].notifications.map((row) => row.type), type ? [type] : []);
            if (action === "FAILURE_CLOSED") assert.equal(order.attempts[0].resolvedById, [admin, admin2][won].id);
        }
    });
}
