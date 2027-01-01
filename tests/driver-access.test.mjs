// Who may use the driver API, the driver's own account and the driver's own notifications
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { addDriver, addOnTheWay, deliver, fail, get, markRead, openOrder, setAvailability } from "./driver.helpers.mjs";
import { addNotification, addOrder, notifications, orderAction, prisma, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";
import { dispatch } from "./trip.helpers.mjs";

const { createSignInSchema, isEmail } = await load("app/[locale]/(auth)/sign-in/_schema/sign-in.schema.ts");

let admin, customer;
before(async () => {
    admin = await signUp({ role: "admin" });
    customer = await signUp();
});
after(() => stop(prisma));

const everyRequest = (attemptId) => ({
    me: (user, options) => get("me", user, "", options),
    orders: (user, options) => get("orders", user, "", options),
    order: (user, options) => openOrder(user, attemptId, options),
    history: (user, options) => get("history", user, "", options),
    notifications: (user, options) => get("notifications", user, "", options),
    availability: (user, options) => setAvailability(user, { isAvailable: false, expected: { availabilityVersion: new Date().toISOString() } }, options),
    read: (user, options) => markRead(user, "any", options),
    deliver: (user, options) => deliver(user, attemptId, options),
    fail: (user, options) => fail(user, attemptId, options),
});

test("only an active driver with a profile gets in, and nothing else is written", async () => {
    const driver = await addDriver();
    const order = await addOnTheWay(customer.id, driver, admin.id);
    const refused = [
        [undefined, 401],
        [customer, 403],
        [admin, 403],
        [await signUp({ role: "driver" }), 403],
        [await addDriver({ banned: true }), 403],
        [await addDriver({ archivedAt: new Date() }), 403],
    ];
    for (const [name, request] of Object.entries(everyRequest(order.attemptId))) {
        for (const [user, status] of refused) {
            const result = await request(user);
            assert.equal(result.status, status, name);
            assert.equal(result.headers.get("cache-control"), "private, no-store");
        }
    }
    assert.equal((await prisma.order.findUnique({ where: { id: order.id } })).status, "OUT_FOR_DELIVERY");
    assert.equal(await prisma.orderEvent.count({ where: { orderId: order.id } }), 0);
});

test("a cookie write needs this site's origin, a mobile token doesn't", async () => {
    const driver = await addDriver();
    const { attemptId } = await addOnTheWay(customer.id, driver, admin.id);
    for (const headers of [{ cookie: driver.cookie.cookie }, { ...driver.cookie, origin: "https://other.example" }]) {
        for (const send of [deliver, fail]) assert.equal((await send(driver, attemptId, { headers })).status, 403);
    }
    // A bad token never falls back to the cookie next to it
    const mixed = { ...driver.cookie, authorization: "Bearer invalid" };
    for (const send of [deliver, fail]) assert.equal((await send(driver, attemptId, { headers: mixed })).status, 401);
    assert.equal((await openOrder(driver, attemptId, { headers: driver.bearer })).status, 200);
    assert.equal((await deliver(driver, attemptId, { headers: driver.bearer })).status, 200);
});

test("a driver reads their own account only", async () => {
    const driver = await addDriver({ name: "Karim", phoneNumber: "01055550001" });
    const { data } = await get("me", driver);
    assert.deepEqual([data.id, data.name, data.phone, data.isAvailable, data.availability], [driver.id, "Karim", "01055550001", true, "AVAILABLE"]);
    assert.equal("email" in data, false);
});

test("turning off keeps the order in hand, busy is never saved, and an old page can't undo a newer change", async () => {
    const driver = await addDriver();
    const { attemptId } = await addOnTheWay(customer.id, driver, admin.id);
    const { data: old } = await get("me", driver);
    assert.equal(old.availability, "BUSY");

    const expected = { availabilityVersion: old.availabilityVersion };
    const off = await setAvailability(driver, { isAvailable: false, expected });
    assert.deepEqual([off.status, off.data.isAvailable], [200, false]);
    assert.equal((await openOrder(driver, attemptId)).data.status, "ASSIGNED");
    assert.equal((await get("orders", driver)).data.orders.length, 1);

    const stale = await setAvailability(driver, { isAvailable: true, expected });
    assert.deepEqual([stale.status, stale.data.code], [409, "DRIVER_CHANGED"]);
    for (const extra of [{ userId: admin.id }, { availability: "BUSY" }]) {
        const body = { isAvailable: true, expected: { availabilityVersion: off.data.availabilityVersion }, ...extra };
        assert.equal((await setAvailability(driver, body)).status, 400);
    }
    assert.equal((await prisma.driverProfile.findUnique({ where: { userId: driver.id } })).isAvailable, false);
    assert.equal((await deliver(driver, attemptId)).status, 200);
});

test("a driver only gets their own assignment notifications", async () => {
    const [driver, other] = [await addDriver(), await addDriver()];
    const order = await addOrder(customer.id);
    const mine = await addNotification(driver.id, order.id, "DRIVER_ASSIGNED");
    const cancelled = await addNotification(driver.id, order.id, "ASSIGNMENT_CANCELLED");
    const theirs = await addNotification(other.id, order.id, "DRIVER_ASSIGNED");
    const hidden = await addNotification(driver.id, order.id, "ORDER_DELIVERED");

    const { data } = await get("notifications", driver);
    assert.equal(data.unreadCount, 2);
    assert.deepEqual(data.notifications.map(({ id }) => id).sort(), [mine.id, cancelled.id].sort());
    assert.deepEqual(data.notifications.find(({ id }) => id === mine.id), {
        id: mine.id, type: "DRIVER_ASSIGNED", orderNumber: order.number, createdAt: mine.createdAt.toISOString(), isRead: false,
    });
    for (const { id } of [theirs, hidden]) {
        assert.equal((await markRead(driver, id)).status, 404);
        assert.equal((await get("notifications", driver, `?cursor=${id}`)).status, 404);
        assert.equal((await prisma.notification.findUnique({ where: { id } })).readAt, null);
    }
    for (let i = 0; i < 2; i++) assert.equal((await markRead(driver, mine.id)).status, 200);
    assert.equal((await get("notifications", driver)).data.unreadCount, 1);
    assert.equal((await notifications("GET", "", { headers: driver.cookie })).status, 403);
});

test("a real assignment and a replacement each reach the right driver", async () => {
    const [first, second] = [await addDriver(), await addDriver()];
    const { id } = await addOrder(customer.id, { status: "IN_PROGRESS" });
    const assigned = await orderAction("assign", id, { headers: admin.cookie, body: { driverId: first.id } });
    assert.equal(assigned.status, 200);
    const types = async (driver) => (await get("notifications", driver)).data.notifications.map(({ type }) => type).sort();
    // Nothing reaches the driver before the trip leaves
    assert.deepEqual([(await get("orders", first)).data.orders, await types(first)], [[], []]);
    const { id: attemptId, tripId } = assigned.data.data.deliveryAttempt;
    assert.equal((await dispatch(admin, tripId, [attemptId])).status, 200);
    assert.deepEqual((await get("orders", first)).data.orders.map((order) => order.attemptId), [attemptId]);

    const body = { driverId: second.id, expectedAttemptId: attemptId };
    assert.equal((await orderAction("replace-driver", id, { headers: admin.cookie, body })).status, 200);

    assert.deepEqual(await types(first), ["ASSIGNMENT_CANCELLED", "DRIVER_ASSIGNED"]);
    assert.deepEqual(await types(second), ["DRIVER_ASSIGNED"]);
    assert.deepEqual((await get("orders", first)).data.orders, []);
    assert.equal((await openOrder(first, attemptId)).status, 404);
});

test("the sign-in field takes an email or a username", () => {
    const schema = createSignInSchema((key) => key);
    const errors = (identifier) => {
        const { success, error } = schema.safeParse({ identifier, password: "password-1" });
        return success ? [] : error.issues.map(({ message }) => message);
    };
    for (const value of ["user@example.com", "karim.ali", " driver_1 "]) assert.deepEqual(errors(value), [], value);
    for (const value of ["", "  "]) assert.deepEqual(errors(value), ["identifierRequired"]);
    for (const value of ["user@", "ab", "has space", "كريم"]) assert.deepEqual(errors(value), ["identifierInvalid"], value);
    assert.deepEqual([isEmail("a@b.co"), isEmail("karim.ali")], [true, false]);
});
