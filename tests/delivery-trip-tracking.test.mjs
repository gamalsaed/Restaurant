// What customers and drivers learn while a trip is put together, sent out and changed
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { addDriver, get } from "./driver.helpers.mjs";
import { notifications, prisma, send, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";
import { addAdmin, addTrip, assign, dispatch, replaceAll, withdraw } from "./trip.helpers.mjs";

const orderRoute = await load("app/api/orders/[orderId]/route.ts");

let admin;
before(async () => {
    admin = await addAdmin();
});
after(() => stop(prisma));

const ok = async (request) => {
    const response = await request;
    assert.equal(response.status, 200, JSON.stringify(response.data));
    return response.data;
};
// The same answer the web page and the mobile app get
const track = async (customer, order) =>
    (await ok(send(orderRoute, "GET", `/orders/${order.id}`, { headers: customer.bearer, params: { orderId: order.id } }))).data;
const heard = async (customer) =>
    (await ok(notifications("GET", "", { headers: customer.cookie }))).notifications.map(({ type }) => type).sort();
const driverHeard = async (driver) =>
    (await ok(get("notifications", driver))).notifications.map(({ type }) => type).sort();
const steps = (details) => details.statusHistory.map(({ status }) => status);

test("the customer sees a driver only after Go, and always the one who has the order now", async () => {
    const customer = await signUp();
    const first = await addDriver({ name: "First Driver", phoneNumber: "01055500001" });
    const second = await addDriver({ name: "Second Driver", phoneNumber: "01055500002" });

    // Assigned and taken back: the customer can't tell
    const early = await addTrip(admin, customer.id, first, [100]);
    const [order] = early.orders;
    assert.deepEqual([(await track(customer, order)).status, "driver" in (await track(customer, order))], ["IN_PROGRESS", false]);
    await ok(withdraw(admin, order, { reason: "Private admin note" }));
    assert.deepEqual([steps(await track(customer, order)), await heard(customer)], [[], []]);

    const { data: given } = await ok(assign(admin, order.id, first.id));
    const { id: attemptId, tripId } = given.deliveryAttempt;
    await ok(dispatch(admin, tripId, [attemptId]));

    const onTheWay = await track(customer, order);
    assert.deepEqual([onTheWay.status, onTheWay.driver], ["OUT_FOR_DELIVERY", { name: "First Driver", phone: "01055500001" }]);
    assert.deepEqual(steps(onTheWay), ["OUT_FOR_DELIVERY"]);

    await ok(replaceAll(admin, { ...order, attemptId }, second.id, [attemptId], { reason: "Private admin note" }));

    const replaced = await track(customer, order);
    assert.deepEqual(replaced.driver, { name: "Second Driver", phone: "01055500002" });
    // Still the one departure
    assert.deepEqual(steps(replaced), ["OUT_FOR_DELIVERY"]);
    const json = JSON.stringify(replaced);
    for (const secret of [tripId, attemptId, first.id, second.id, admin.id, "First Driver", "Private admin note", "tripId", "DISPATCHED", "ASSIGNMENT_CANCELLED"]) {
        assert.equal(json.includes(secret), false, secret);
    }

    assert.deepEqual(await heard(customer), ["ASSIGNMENT_UPDATED", "ORDER_OUT_FOR_DELIVERY"]);
    assert.deepEqual(await driverHeard(first), ["ASSIGNMENT_CANCELLED", "DRIVER_ASSIGNED"]);
    assert.deepEqual(await driverHeard(second), ["DRIVER_ASSIGNED"]);
});

test("customers who share a trip learn only about their own order", async () => {
    const [mona, sara] = [await signUp(), await signUp()];
    const driver = await addDriver();
    const one = await addTrip(admin, mona.id, driver, [100]);
    const two = await addTrip(admin, sara.id, driver, [200]);
    assert.equal(two.id, one.id);
    await ok(dispatch(admin, one.id, [...one.attemptIds, ...two.attemptIds]));

    for (const [customer, own, others] of [[mona, one.orders[0], two.orders[0]], [sara, two.orders[0], one.orders[0]]]) {
        const json = JSON.stringify(await track(customer, own));
        for (const secret of [others.id, one.id, "orderCount", "remainingCash"]) assert.equal(json.includes(secret), false, secret);
        assert.deepEqual(await heard(customer), ["ORDER_OUT_FOR_DELIVERY"]);
        const theirs = await send(orderRoute, "GET", `/orders/${others.id}`, { headers: customer.bearer, params: { orderId: others.id } });
        assert.equal(theirs.status, 404);
    }
    // One notification for each order, so the driver can tell what they took
    assert.deepEqual(await driverHeard(driver), ["DRIVER_ASSIGNED", "DRIVER_ASSIGNED"]);
});
