import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import pg from "pg";
import { addOrder, adminOrderDetails, adminOrders, deliveryOptions, driverOptions, notifications, orderAction, prisma, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";
import { dispatch } from "./trip.helpers.mjs";

const { OrderStatus } = await load("../generated/prisma/enums.ts");

const way = "OUT_FOR_DELIVERY";
const rules = {
    // The order waits in the driver's trip, and nobody is told until it leaves
    assign: { from: "IN_PROGRESS", to: "IN_PROGRESS", action: "ASSIGNED" },
    reassign: { from: "FAILED_DELIVERY", to: way, action: "REASSIGNED" },
};
const names = Object.keys(rules);

let admin, admin2, customer, oldDriver;
before(async () => {
    admin = await signUp({ role: "admin", name: "Maryam" });
    admin2 = await signUp({ role: "admin", name: "Salma" });
    customer = await signUp();
    oldDriver = await addDriver({ name: "Old Driver" });
});
after(() => stop(prisma));

async function addDriver(data, isAvailable = true) {
    const user = await signUp({ role: "driver", name: "Karim", phoneNumber: "01033345678", ...data });
    const { number } = await prisma.driverProfile.create({ data: { userId: user.id, isAvailable } });
    return { ...user, number };
}

const failed = { status: "FAILED", completedAt: new Date("2026-06-27T12:06:00Z"), failureReason: "NO_ANSWER", failureNote: "No reply" };
const resolved = (resolution) => ({ ...failed, resolution, resolutionNote: "why", resolvedAt: new Date("2026-06-27T12:30:00Z"), resolvedById: admin2.id });
const attempt = (attemptNumber, data) => ({ attemptNumber, driverId: oldDriver.id, assignedById: admin2.id, ...data });

const addFor = async (status, attempts = status === "FAILED_DELIVERY" ? [attempt(1, failed)] : [], customerId = customer.id) => {
    const order = await addOrder(customerId, {
        status, updatedAt: new Date("2026-06-27T12:00:00Z"), attempts: { create: attempts },
        events: { create: { action: "CREATED", toStatus: "PENDING", createdAt: new Date("2026-06-27T11:26:00Z") } },
    });
    const latest = await prisma.deliveryAttempt.findFirst({ where: { orderId: order.id }, orderBy: { attemptNumber: "desc" } });
    return { ...order, attemptId: latest?.id ?? "none" };
};
const bodyOf = (name, order, driver) => ({ driverId: driver.id, ...(name === "reassign" && { expectedAttemptId: order.attemptId }) });
const post = (name, order, driver, options = {}) => orderAction(name, order.id, { headers: admin.cookie, body: bodyOf(name, order, driver), ...options });

// Everything an assignment could touch
const snapshot = async () => {
    const byId = { orderBy: { id: "asc" } };
    return JSON.parse(JSON.stringify(await Promise.all([
        prisma.order.findMany(byId), prisma.deliveryAttempt.findMany(byId), prisma.orderEvent.findMany(byId),
        prisma.notification.findMany(byId), prisma.user.findMany(byId), prisma.driverProfile.findMany({ orderBy: { userId: "asc" } }),
        prisma.deliveryTrip.findMany(byId),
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
const unauthorized = [401, { error: "Unauthorized" }];
const forbidden = [403, { error: "Forbidden" }];
const invalid = [400, { error: "Invalid data" }];

for (const name of names) {
    const { from, to, action } = rules[name];
    const isAssign = name === "assign";

    test(`${name}: saves the attempt, the order, one event${isAssign ? " and a waiting trip" : " and two notifications"}, and nothing else`, async () => {
        const driver = await addDriver();
        const order = await addFor(from);
        const old = await snapshot();
        const start = Date.now();
        const result = await post(name, order, driver);
        assert.equal(result.status, 200);
        assertPrivate(result);

        const now = await snapshot();
        const added = (table) => now[table].filter(({ id }) => !old[table].some((row) => row.id === id));
        const { updatedAt, eventId, deliveryAttempt } = result.data.data;
        const attemptNumber = isAssign ? 1 : 2;
        const trip = isAssign ? { tripId: deliveryAttempt.tripId } : {};
        assert.ok(Date.parse(updatedAt) >= start && Date.parse(updatedAt) <= Date.now());
        assert.deepEqual(result.data, {
            success: true,
            data: {
                id: order.id, number: order.number, status: to, action, eventId, updatedAt,
                deliveryAttempt: {
                    id: deliveryAttempt.id, attemptNumber, status: "ASSIGNED", assignedAt: updatedAt, ...trip,
                    driver: { id: driver.id, number: driver.number, name: "Karim", phone: "01033345678" },
                },
            },
        });

        const nothing = { completedAt: null, failureReason: null, failureNote: null, resolution: null, resolutionNote: null, resolvedAt: null, resolvedById: null };
        assert.deepEqual(added(1), [{ id: deliveryAttempt.id, orderId: order.id, driverId: driver.id, attemptNumber, status: "ASSIGNED", assignedById: admin.id, assignedAt: updatedAt, tripId: trip.tripId ?? null, ...nothing }]);
        assert.deepEqual(added(2), [{ id: eventId, orderId: order.id, actorId: admin.id, action, fromStatus: from, toStatus: to, reason: null, createdAt: updatedAt }]);
        assert.deepEqual(
            added(3).map(({ recipientId, type, eventId: event, readAt }) => [recipientId, type, event, readAt]).sort(),
            isAssign ? [] : [[customer.id, "ORDER_OUT_FOR_DELIVERY", eventId, null], [driver.id, "DRIVER_ASSIGNED", eventId, null]].sort(),
        );
        assert.deepEqual(
            added(6).map(({ id, driverId, status, createdById, createdAt, dispatchedAt }) => [id, driverId, status, createdById, createdAt, dispatchedAt]),
            isAssign ? [[trip.tripId, driver.id, "PREPARING", admin.id, updatedAt, null]] : [],
        );

        // The failed attempt only gets its answer, and the driver's own switch stays as it was
        const wanted = structuredClone(old);
        Object.assign(wanted[0].find(({ id }) => id === order.id), { status: to, updatedAt });
        if (name === "reassign") Object.assign(wanted[1].find(({ id }) => id === order.attemptId), { resolution: "REASSIGNED", resolvedAt: updatedAt, resolvedById: admin.id });
        for (const table of [1, 2, 3, 6]) {
            const ids = added(table).map(({ id }) => id);
            now[table] = now[table].filter(({ id }) => !ids.includes(id));
        }
        assert.deepEqual(now, wanted);
    });

    test(`${name}: the details, the list and the driver options show it right away`, async () => {
        const driver = await addDriver({ name: `Shown ${name}` });
        const order = await addFor(from);
        const { data: { data: saved } } = await post(name, order, driver);
        const headers = admin.cookie;

        const { data: { data } } = await adminOrderDetails(order.id, { headers });
        assert.deepEqual([data.status, data.updatedAt], [to, saved.updatedAt]);
        assert.deepEqual(data.driver, { ...saved.deliveryAttempt.driver, attemptStatus: "ASSIGNED" });
        assert.deepEqual(data.events.at(-1), { id: saved.eventId, action, fromStatus: from, toStatus: to, reason: null, createdAt: saved.updatedAt, actor: { id: admin.id, name: "Maryam" } });
        if (name === "reassign") {
            const { status, failureReason, failureNote, resolution, driver: first } = data.deliveryAttempts[0];
            assert.deepEqual([status, failureReason, failureNote, resolution, first.id], ["FAILED", "NO_ANSWER", "No reply", "REASSIGNED", oldDriver.id]);
        }
        const { data: list } = await adminOrders(`?driverId=${driver.id}&status=${to}`, { headers });
        assert.deepEqual(list.data.map((row) => [row.id, row.driver]), [[order.id, { id: driver.id, number: driver.number, name: driver.name ?? `Shown ${name}` }]]);

        const { attemptId, driverId, trip } = data.activeDelivery;
        assert.deepEqual([attemptId, driverId], [saved.deliveryAttempt.id, driver.id]);
        assert.deepEqual(trip, isAssign ? { id: saved.deliveryAttempt.tripId, status: "PREPARING", orderCount: 1, dispatchBlocker: null } : null);

        const { data: options } = await driverOptions(order.id, `?search=DRV-${driver.number}`, { headers });
        const { activeOrders, availability, canAssign, isAvailable, openTrip } = options.data.find(({ id }) => id === driver.id);
        // A driver who hasn't left can take more orders
        assert.deepEqual([activeOrders, availability, canAssign, isAvailable], isAssign ? [1, "PREPARING", true, true] : [1, "BUSY", false, true]);
        assert.deepEqual(openTrip, isAssign ? { id: saved.deliveryAttempt.tripId, status: "PREPARING" } : null);
    });

    test(`${name}: every other status is refused`, async () => {
        const driver = await addDriver();
        for (const status of Object.values(OrderStatus).filter((status) => status !== from)) {
            // Even with a failure that could be reassigned
            const order = await addFor(status, [attempt(1, failed)]);
            await assertConflict(() => post(name, order, driver), "INVALID_ORDER_TRANSITION");
        }
    });

    test(`${name}: an order a driver still has is refused`, async () => {
        const driver = await addDriver();
        const holder = await addDriver();
        const order = await addFor(from, [attempt(1, failed), attempt(2, { driverId: holder.id })]);
        await assertConflict(() => post(name, order, driver), "ORDER_STATE_CONFLICT");
    });

    test(`${name}: only a free driver who still works here`, async () => {
        const order = await addFor(from);
        const busy = await addDriver();
        await addFor(way, [attempt(1, { driverId: busy.id })]);
        const off = await addDriver({}, false);
        const refused = [[busy, "DRIVER_BUSY"], [off, "DRIVER_UNAVAILABLE"]];
        for (const data of [
            { role: "user" }, { role: "admin" }, { archivedAt: new Date() },
            { banned: true }, { banned: true, banExpires: new Date(Date.now() + 60_000) },
        ]) refused.push([await addDriver(data), "DRIVER_NOT_ELIGIBLE"]);
        for (const [driver, code] of refused) await assertConflict(() => post(name, order, driver), code);

        // A driver without a profile was never one, the same as an unknown id
        for (const { id } of [await signUp({ role: "driver" }), customer, { id: "missing" }]) await assertRefused(() => post(name, order, { id }), 404, { error: "Driver not found" });
        // The number people see isn't the id
        await assertRefused(() => post(name, order, { id: String(oldDriver.number) }), 404, { error: "Driver not found" });

        for (const data of [{ banned: true, banExpires: new Date(Date.now() - 60_000) }, { banned: null }]) {
            assert.equal((await post(name, await addFor(from), await addDriver(data))).status, 200);
        }
    });

    test(`${name}: only finished attempts don't make a driver busy`, async () => {
        const driver = await addDriver();
        for (const data of [failed, { status: "DELIVERED" }, { status: "CANCELLED" }]) await addFor("DELIVERED", [attempt(1, { ...data, driverId: driver.id })]);
        assert.equal((await post(name, await addFor(from), driver)).status, 200);
    });

    test(`${name}: sending it twice saves it once`, async () => {
        const driver = await addDriver();
        const order = await addFor(from);
        assert.equal((await post(name, order, driver)).status, 200);
        // An assigned order keeps its status, so what stops it is the delivery it already has
        await assertConflict(() => post(name, order, driver), isAssign ? "ORDER_STATE_CONFLICT" : "INVALID_ORDER_TRANSITION");
        const other = await addFor(from);
        if (isAssign) assert.equal((await post(name, other, driver)).status, 200);
        else await assertConflict(() => post(name, other, driver), "DRIVER_BUSY");
    });

    test(`${name}: only an active admin gets in, before anything else is looked at`, async () => {
        const driver = await addDriver();
        const order = await addFor(from);
        const requests = [[order, {}], [{ id: "missing" }, {}], [{ id: "bad id" }, {}], [order, { body: undefined, text: "{broken" }]];
        const refuse = async (headers, answer) => {
            for (const [target, options] of requests) await assertRefused(() => post(name, target, driver, { ...options, headers }), ...answer);
        };
        const { cookie, origin } = admin.cookie;
        for (const headers of [{}, { authorization: "Bearer made-up" }, { cookie, origin, authorization: "Bearer made.up" }]) await refuse(headers, unauthorized);
        for (const data of [{}, { role: "driver" }, { role: "admin", banned: true }, { role: "admin", archivedAt: new Date() }]) {
            const user = await signUp(data);
            await refuse(user.cookie, forbidden);
            await refuse(user.bearer, forbidden);
            // Their token counts, not the admin's cookie next to it
            await refuse({ ...admin.cookie, ...user.bearer }, forbidden);
        }
        for (const headers of [{ cookie }, { cookie, origin: "https://evil.example" }, { cookie, origin: "null" }]) await refuse(headers, forbidden);

        for (const headers of [admin.cookie, admin.bearer]) {
            const { status, data } = await post(name, await addFor(from), await addDriver(), { headers });
            assert.equal(status, 200);
            assert.equal((await prisma.deliveryAttempt.findUnique({ where: { id: data.data.deliveryAttempt.id } })).assignedById, admin.id);
        }
    });

    test(`${name}: bad ids, bodies and extra fields are refused`, async () => {
        const driver = await addDriver();
        const order = await addFor(from);
        const body = bodyOf(name, order, driver);
        for (const id of ["", " ", "a b", "a\0b", "../orders", "a".repeat(101)]) await assertRefused(() => post(name, { ...order, id }, driver), ...invalid);
        await assertRefused(() => post(name, { ...order, id: "missing" }, driver), 404, { error: "Order not found" });
        for (const field of Object.keys(body)) {
            for (const value of [undefined, null, "", " ", "a b", "a\0b", 5, ["x"], { not: "x" }, "a".repeat(101)]) await assertRefused(() => post(name, order, driver, { body: { ...body, [field]: value } }), ...invalid);
        }
        for (const extra of [
            { adminId: admin2.id }, { actorId: admin2.id }, { assignedById: admin2.id }, { status: "DELIVERED" }, { isAvailable: true }, { canAssign: true },
            { attemptNumber: 9 }, { assignedAt: "2020-01-01" }, { resolution: "CLOSED" }, { other: null },
        ]) await assertRefused(() => post(name, order, driver, { body: { ...body, ...extra } }), ...invalid);

        const json = { ...admin.cookie, "content-type": "application/json" };
        for (const text of ["{", "null", "[]", '"text"']) await assertRefused(() => post(name, order, driver, { body: undefined, text, headers: json }), ...invalid);
        await assertRefused(() => post(name, order, driver, { body: undefined }), ...invalid);
        const plain = { ...admin.cookie, "content-type": "text/plain" };
        await assertRefused(() => post(name, order, driver, { body: undefined, text: JSON.stringify(body), headers: plain }), 415, { error: "Only JSON is supported" });
    });

    test(`${name}: a failed save rolls everything back`, async (t) => {
        t.mock.method(console, "error", () => {});
        const driver = await addDriver();
        const order = await addFor(from);
        const refused = () => assertRefused(() => post(name, order, driver), 500, { error: "Something went wrong" });
        // The tables really refuse the row, so this is the database's own rollback
        await prisma.$executeRaw`ALTER TABLE "DeliveryAttempt" ADD CONSTRAINT "broken" CHECK ("status" <> 'ASSIGNED') NOT VALID`;
        await refused();
        await prisma.$executeRaw`ALTER TABLE "DeliveryAttempt" DROP CONSTRAINT "broken"`;
        await prisma.$executeRaw`ALTER TABLE "OrderEvent" ADD CONSTRAINT "broken" CHECK (false) NOT VALID`;
        await refused();
        await prisma.$executeRaw`ALTER TABLE "OrderEvent" DROP CONSTRAINT "broken"`;
        if (isAssign) {
            await prisma.$executeRaw`ALTER TABLE "DeliveryTrip" ADD CONSTRAINT "broken" CHECK (false) NOT VALID`;
            await refused();
            await prisma.$executeRaw`ALTER TABLE "DeliveryTrip" DROP CONSTRAINT "broken"`;
        } else {
            // The driver's notification is the very last thing saved
            await prisma.$executeRaw`ALTER TABLE "Notification" ADD CONSTRAINT "broken" CHECK ("type" <> 'DRIVER_ASSIGNED') NOT VALID`;
            await refused();
            await prisma.$executeRaw`ALTER TABLE "Notification" DROP CONSTRAINT "broken"`;
        }
        assert.equal((await post(name, order, driver)).status, 200);
    });

    test(`${name}: a conflict while waiting for the driver is a 409 too`, async (t) => {
        const driver = await addDriver();
        const order = await addFor(from);
        const { query } = pg.Client.prototype;
        for (const code of ["40P01", "40001"]) {
            // Only the query that locks the driver
            const mock = t.mock.method(pg.Client.prototype, "query", function (config, ...rest) {
                if (!config.text?.includes("FOR UPDATE OF d")) return query.call(this, config, ...rest);
                return Promise.reject(Object.assign(new Error("secret detail"), { code, severity: "ERROR" }));
            });
            await assertConflict(() => post(name, order, driver), "ORDER_STATE_CONFLICT");
            mock.mock.restore();
        }
        assert.equal((await post(name, order, driver)).status, 200);
    });

    // The test database takes one transaction at a time, so these can't prove what two at once would do
    test(`${name}: two at once for one order, or for one driver`, async () => {
        for (let i = 0; i < 4; i++) {
            const order = await addFor(from);
            const drivers = [await addDriver(), await addDriver()];
            const sameOrder = await Promise.all([post(name, order, drivers[0]), post(name, order, drivers[1], { headers: admin2.cookie })]);
            assert.deepEqual(sameOrder.map(({ status }) => status).sort(), [200, 409]);
            assert.equal(await prisma.deliveryAttempt.count({ where: { orderId: order.id, status: "ASSIGNED" } }), 1);

            const driver = await addDriver();
            const sameDriver = await Promise.all([post(name, await addFor(from), driver), post(name, await addFor(from), driver, { headers: admin2.cookie })]);
            // Two orders can wait in one trip, but only one can leave with the driver right away
            assert.deepEqual(sameDriver.map(({ status, data }) => data.code ?? status).sort(), isAssign ? [200, 200] : [200, "DRIVER_BUSY"]);
            assert.equal(await prisma.deliveryAttempt.count({ where: { driverId: driver.id } }), isAssign ? 2 : 1);
            assert.equal(await prisma.deliveryTrip.count({ where: { driverId: driver.id } }), isAssign ? 1 : 0);
        }
    });
}

test("assign: the number follows an attempt the restaurant withdrew", async () => {
    const order = await addFor("IN_PROGRESS", [attempt(1, { status: "CANCELLED" })]);
    const { data } = await post("assign", order, await addDriver());
    assert.equal(data.data.deliveryAttempt.attemptNumber, 2);
});

test("reassign: only the latest open failure, and only the one the admin saw", async () => {
    const driver = await addDriver();
    const check = async (attempts, code, change = {}) => {
        const order = await addFor("FAILED_DELIVERY", attempts);
        await assertConflict(() => post("reassign", { ...order, ...change }, driver), code);
    };
    await check([], "DELIVERY_FAILURE_NOT_FOUND");
    for (const status of ["CANCELLED", "DELIVERED"]) await check([attempt(1, failed), attempt(2, { status })], "DELIVERY_FAILURE_NOT_FOUND");
    for (const resolution of ["CLOSED", "REASSIGNED"]) await check([attempt(1, resolved(resolution))], "DELIVERY_FAILURE_ALREADY_RESOLVED");
    await check([attempt(1, failed), attempt(2, resolved("CLOSED"))], "DELIVERY_FAILURE_ALREADY_RESOLVED");
    await check([attempt(1, failed)], "DELIVERY_ATTEMPT_CHANGED", { attemptId: "missing" });
    await check([attempt(1, failed)], "DELIVERY_ATTEMPT_CHANGED", { attemptId: (await addFor("FAILED_DELIVERY")).attemptId });

    // Saved newest first, so the row order can't give the right one by luck
    const order = await addFor("FAILED_DELIVERY", [attempt(10, failed), attempt(2, resolved("REASSIGNED")), attempt(1, resolved("REASSIGNED"))]);
    const readOld = () => prisma.deliveryAttempt.findMany({ where: { orderId: order.id, attemptNumber: { lt: 10 } }, orderBy: { attemptNumber: "asc" } });
    const old = await readOld();
    await assertConflict(() => post("reassign", { ...order, attemptId: old[1].id }, driver), "DELIVERY_ATTEMPT_CHANGED");
    const { data } = await post("reassign", order, driver);
    assert.equal(data.data.deliveryAttempt.attemptNumber, 11);
    assert.deepEqual(await readOld(), old);
});

test("reassign: the same driver can try again", async () => {
    const order = await addFor("FAILED_DELIVERY");
    const { status, data } = await post("reassign", order, oldDriver);
    assert.deepEqual([status, data.data.deliveryAttempt.driver.id], [200, oldDriver.id]);
    await prisma.deliveryAttempt.update({ where: { id: data.data.deliveryAttempt.id }, data: { status: "DELIVERED" } });
});

test("one after the other: cancel or close against giving it to a driver", async () => {
    const reason = { headers: admin2.cookie, body: { reason: "why" } };
    const driver = await addDriver();
    const cancelled = await addFor("IN_PROGRESS");
    await orderAction("cancel", cancelled.id, reason);
    await assertConflict(() => post("assign", cancelled, driver), "INVALID_ORDER_TRANSITION");
    const closed = await addFor("FAILED_DELIVERY");
    await orderAction("close-failure", closed.id, reason);
    await assertConflict(() => post("reassign", closed, driver), "DELIVERY_FAILURE_ALREADY_RESOLVED");

    const assigned = await addFor("IN_PROGRESS");
    assert.equal((await post("assign", assigned, driver)).status, 200);
    // It has to be withdrawn from the driver first
    await assertConflict(() => orderAction("cancel", assigned.id, reason), "ORDER_STATE_CONFLICT");
    const reassigned = await addFor("FAILED_DELIVERY");
    assert.equal((await post("reassign", reassigned, await addDriver())).status, 200);
    await assertConflict(() => orderAction("close-failure", reassigned.id, reason), "INVALID_ORDER_TRANSITION");
});

test("customers hear that it's on the way when the trip leaves, and never the driver's notification", async () => {
    const own = await signUp();
    const driver = await addDriver();
    const assigned = await post("assign", await addFor("IN_PROGRESS", [], own.id), driver);
    assert.equal(assigned.status, 200);
    const heard = async () => (await notifications("GET", "", { headers: own.cookie })).data.notifications.map(({ type }) => type);
    assert.deepEqual(await heard(), []);
    const { id, tripId } = assigned.data.data.deliveryAttempt;
    assert.equal((await dispatch(admin, tripId, [id])).status, 200);
    assert.deepEqual(await heard(), ["ORDER_OUT_FOR_DELIVERY"]);
    // The customer feed is for customers
    assert.equal((await notifications("GET", "", { headers: driver.cookie })).status, 403);
});

test("driver options: who is shown, and who can take the order", async () => {
    const { id } = await addFor("IN_PROGRESS");
    const tag = "Options";
    const add = (name, data, isAvailable) => addDriver({ name: `${tag} ${name}`, ...data }, isAvailable);
    const free = await add("free", { phoneNumber: null });
    const busy = await add("busy");
    // Two orders can't happen through the API, but the count has to be true
    for (let i = 0; i < 2; i++) await addFor(way, [attempt(1, { driverId: busy.id })]);
    await addFor("DELIVERED", [attempt(1, { ...failed, driverId: busy.id }), attempt(2, { status: "DELIVERED", driverId: busy.id })]);
    const off = await add("off", {}, false);
    const offAndBusy = await add("off and busy", {}, false);
    await addFor(way, [attempt(1, { driverId: offAndBusy.id })]);
    const banEnded = await add("ban ended", { banned: true, banExpires: new Date(Date.now() - 60_000) });
    for (const data of [{ banned: true }, { banned: true, banExpires: new Date(Date.now() + 60_000) }, { archivedAt: new Date() }, { role: "user" }, { role: "admin" }]) {
        const former = await add("gone", data);
        await addFor("DELIVERED", [attempt(1, { status: "DELIVERED", driverId: former.id })]);
    }
    await signUp({ role: "driver", name: `${tag} no profile` });

    const result = await driverOptions(id, `?search=${tag}`, { headers: admin.cookie });
    assert.equal(result.status, 200);
    assertPrivate(result);
    const row = ({ id, number }, name, isAvailable, activeOrders, availability, phone = "01033345678") =>
        ({ id, number, name: `${tag} ${name}`, phone, isAvailable, activeOrders, availability, openTrip: null, canAssign: availability === "AVAILABLE" });
    assert.deepEqual(result.data, {
        success: true,
        data: [
            row(free, "free", true, 0, "AVAILABLE", null), row(busy, "busy", true, 2, "BUSY"), row(off, "off", false, 0, "UNAVAILABLE"),
            row(offAndBusy, "off and busy", false, 1, "UNAVAILABLE"), row(banEnded, "ban ended", true, 0, "AVAILABLE"),
        ],
        pagination: { page: 1, limit: 10, total: 5, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
    });

    // The orders filter still offers drivers who left
    const { data: { data: filter } } = await deliveryOptions({ headers: admin.cookie });
    assert.equal(filter.filter(({ name }) => name === `${tag} gone`).length, 5);
});

test("driver options: search by name, phone and number", async () => {
    const { id } = await addFor("IN_PROGRESS");
    const headers = admin.cookie;
    const ahmed = await addDriver({ name: "Ahmed 100%", phoneNumber: "01255500011" });
    const under = await addDriver({ name: "أحمد_سعيد \\ x", phoneNumber: "01255500022" });
    const find = async (search) => (await driverOptions(id, `?limit=100&search=${encodeURIComponent(search)}`, { headers })).data.data.map(({ id }) => id);
    assert.deepEqual(await find("ahMED"), [ahmed.id]);
    assert.deepEqual(await find("  أحمد "), [under.id]);
    assert.deepEqual(await find("012555000"), [ahmed.id, under.id]);
    // Normal characters, not "anything"
    assert.deepEqual([await find("%"), await find("_"), await find("\\")], [[ahmed.id], [under.id], [under.id]]);
    for (const search of [`DRV-${String(ahmed.number).padStart(3, "0")}`, `drv${ahmed.number}`]) assert.deepEqual(await find(search), [ahmed.id]);
    for (const search of [`#${ahmed.number}`, String(ahmed.number)]) assert.ok((await find(search)).includes(ahmed.id));
    for (const search of ["99999999999999999999", "DRV-99999999999", "DRV-0", "' OR 1=1 --", "nobody"]) assert.deepEqual(await find(search), []);
    const { data: all } = await driverOptions(id, "?search=%20&limit=100", { headers });
    assert.ok(all.pagination.total > 10);
});

test("driver options: pages keep one order and never repeat a driver", async () => {
    const { id } = await addFor("PENDING");
    const headers = admin.cookie;
    const added = [];
    for (let i = 0; i < 5; i++) added.push((await addDriver({ name: "Paged" })).id);
    const page = async (query) => (await driverOptions(id, `?search=paged&${query}`, { headers })).data;
    const pages = [await page("limit=2"), await page("limit=2&page=2"), await page("limit=2&page=3")];
    assert.deepEqual(pages.flatMap(({ data }) => data.map((row) => row.id)), added);
    assert.deepEqual(pages[1].pagination, { page: 2, limit: 2, total: 5, totalPages: 3, hasNextPage: true, hasPreviousPage: true });
    assert.deepEqual(await page("limit=2&page=9"), { success: true, data: [], pagination: { page: 9, limit: 2, total: 5, totalPages: 3, hasNextPage: false, hasPreviousPage: true } });
});

test("driver options: admins only, and bad input is refused", async () => {
    const { id } = await addFor("IN_PROGRESS");
    const get = (orderId, query, headers = admin.cookie) => driverOptions(orderId, query, { headers });
    const banned = await signUp({ role: "admin", banned: true });
    const archived = await signUp({ role: "admin", archivedAt: new Date() });
    for (const target of [id, "missing", "bad id"]) {
        for (const headers of [{}, { authorization: "Bearer made-up" }]) await assertRefused(() => get(target, "?page=x", headers), ...unauthorized);
        for (const user of [customer, oldDriver, banned, archived]) {
            for (const headers of [user.cookie, user.bearer]) await assertRefused(() => get(target, "?page=x", headers), ...forbidden);
        }
    }
    assert.equal((await get(id, "", admin.bearer)).status, 200);
    for (const query of ["page=0", "page=-1", "page=1.5", "page=x", "limit=0", "limit=101", "limit=", "page=2147483647&limit=100", `search=${"a".repeat(101)}`, "search=a%00b"]) await assertRefused(() => get(id, `?${query}`), ...invalid);
    await assertRefused(() => get("a b", ""), ...invalid);
    await assertRefused(() => get("missing", ""), 404, { error: "Order not found" });
});

test("driver options: more drivers don't mean more queries", async (t) => {
    const { id } = await addFor("IN_PROGRESS");
    const count = async (limit) => {
        const before = await prisma.$queryRaw`SELECT 1`.then(() => queries);
        await driverOptions(id, `?limit=${limit}`, { headers: admin.cookie });
        return queries - before;
    };
    let queries = 0;
    const { query } = pg.Client.prototype;
    t.mock.method(pg.Client.prototype, "query", function (...args) {
        queries++;
        return query.apply(this, args);
    });
    const few = await count(1);
    assert.ok(few > 0);
    assert.equal(await count(100), few);
});
