// What the driver sees and can do while their trip goes from waiting to done
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { addDriver, addOnTheWay, deliver, fail, get, openOrder, setAvailability } from "./driver.helpers.mjs";
import { prisma, signUp } from "./helpers.mjs";
import { stop } from "./setup.mjs";
import {
    addAdmin, addDispatchedTrip, addReadyOrder, addTrip, assign, checkInvariants, dispatch, refused, statusOf, tripOf,
} from "./trip.helpers.mjs";

let admin, customer;
before(async () => {
    [admin, customer] = [await addAdmin(), await signUp()];
});
after(() => stop(prisma));

const work = async (driver) => {
    const { status, data } = await get("orders", driver);
    assert.equal(status, 200, JSON.stringify(data));
    return data;
};
// Both screens must agree on what the driver is doing
const stateOf = async (driver) => {
    const [{ data: me }, data] = [await get("me", driver), await work(driver)];
    assert.equal(me.state, data.state);
    assert.equal(me.isAvailable, data.isAvailable);
    return [data.state, data.isAvailable];
};
const turn = async (driver, isAvailable) => {
    const { data: me } = await get("me", driver);
    const response = await setAvailability(driver, { isAvailable, expected: { availabilityVersion: me.availabilityVersion } });
    assert.equal(response.status, 200, JSON.stringify(response.data));
};
const counts = async (driver) => {
    const { trip } = await work(driver);
    return trip && [trip.orderCount, trip.remaining, trip.delivered, trip.failed, trip.remainingCash];
};

test("the state follows the trip, and the driver's own switch stays as they left it", async () => {
    const driver = await addDriver();
    assert.deepEqual(await stateOf(driver), ["AVAILABLE", true]);
    await turn(driver, false);
    assert.deepEqual(await stateOf(driver), ["UNAVAILABLE", false]);
    await turn(driver, true);

    const trip = await addTrip(admin, customer.id, driver, [100]);
    assert.deepEqual(await stateOf(driver), ["PREPARING", true]);
    // The switch doesn't hide work that is already theirs
    await turn(driver, false);
    assert.deepEqual(await stateOf(driver), ["PREPARING", false]);
    await turn(driver, true);
    assert.equal((await dispatch(admin, trip.id, trip.attemptIds)).status, 200);
    assert.deepEqual(await stateOf(driver), ["ON_THE_WAY", true]);
    await turn(driver, false);
    assert.deepEqual(await stateOf(driver), ["ON_THE_WAY", false]);

    assert.equal((await deliver(driver, trip.attemptIds[0])).status, 200);
    assert.deepEqual(await stateOf(driver), ["UNAVAILABLE", false]);
    assert.equal((await prisma.driverProfile.findUnique({ where: { userId: driver.id } })).isAvailable, false);
});

test("before Go the driver can't open, deliver or fail an order", async () => {
    const driver = await addDriver();
    const { attemptIds: [attemptId] } = await addTrip(admin, customer.id, driver, [100]);

    assert.equal((await openOrder(driver, attemptId)).status, 404);
    await refused(() => deliver(driver, attemptId), 409, "DELIVERY_ATTEMPT_CHANGED");
    await refused(() => fail(driver, attemptId), 409, "DELIVERY_ATTEMPT_CHANGED");
    assert.deepEqual((await work(driver)).orders, []);
});

test("each order of a trip ends on its own, and the last one ends the trip", async () => {
    const driver = await addDriver();
    const orders = [];
    for (const [total, paymentStatus] of [[100, "UNPAID"], [200, "UNPAID"], [300, "UNPAID"], [400, "COLLECTED"]]) {
        const order = await addReadyOrder(customer.id, total, { paymentStatus });
        const { data } = await assign(admin, order.id, driver.id);
        orders.push({ ...order, attemptId: data.data.deliveryAttempt.id, tripId: data.data.deliveryAttempt.tripId });
    }
    const [first, second, third, paid] = orders;
    const { tripId } = first;
    assert.equal((await dispatch(admin, tripId, orders.map(({ attemptId }) => attemptId))).status, 200);

    assert.deepEqual(await counts(driver), [4, 4, 0, 0, "600.00"]);
    assert.deepEqual((await work(driver)).orders.map(({ attemptId, cashToCollect }) => [attemptId, cashToCollect]).sort(),
        orders.map(({ attemptId }, i) => [attemptId, ["100.00", "200.00", "300.00", "0.00"][i]]).sort());
    const opened = await openOrder(driver, paid.attemptId);
    assert.deepEqual([opened.status, opened.data.total, opened.data.paymentStatus, opened.data.cashToCollect], [200, "400.00", "COLLECTED", "0.00"]);

    assert.equal((await deliver(driver, first.attemptId)).status, 200);
    assert.deepEqual(await counts(driver), [4, 3, 1, 0, "500.00"]);
    assert.equal((await fail(driver, second.attemptId)).status, 200);
    assert.deepEqual(await counts(driver), [4, 2, 1, 1, "300.00"]);
    // A failed order doesn't end a trip that still has orders
    assert.equal((await tripOf(tripId)).status, "ON_THE_WAY");
    assert.equal((await deliver(driver, paid.attemptId)).status, 200);
    assert.deepEqual(await counts(driver), [4, 1, 2, 1, "300.00"]);
    assert.equal((await deliver(driver, third.attemptId)).status, 200);

    const trip = await tripOf(tripId);
    assert.equal(trip.status, "COMPLETED");
    assert.ok(trip.completedAt);
    const data = await work(driver);
    assert.deepEqual([data.state, data.trip, data.orders, data.today], ["AVAILABLE", null, [], { delivered: 3, failed: 1 }]);
    assert.deepEqual(await statusOf(orders), ["DELIVERED", "FAILED_DELIVERY", "DELIVERED", "DELIVERED"]);
    assert.equal((await prisma.order.findUnique({ where: { id: second.id } })).paymentStatus, "UNPAID");
    await checkInvariants();
});

test("a trip whose only order fails is over too", async () => {
    const driver = await addDriver();
    const trip = await addDispatchedTrip(admin, customer.id, driver, [100]);

    assert.equal((await fail(driver, trip.attemptIds[0])).status, 200);

    assert.equal((await tripOf(trip.id)).status, "COMPLETED");
    assert.deepEqual(await stateOf(driver), ["AVAILABLE", true]);
});

test("another driver can't see or end the deliveries of a trip", async () => {
    const [driver, other] = [await addDriver(), await addDriver()];
    const { attemptIds: [attemptId] } = await addDispatchedTrip(admin, customer.id, driver, [100]);

    assert.equal((await openOrder(other, attemptId)).status, 404);
    await refused(() => deliver(other, attemptId), 404);
    await refused(() => fail(other, attemptId), 404);
    assert.deepEqual([(await work(other)).orders, (await work(other)).trip], [[], null]);
});

test("a delivery made before trips still works without one", async () => {
    const driver = await addDriver();
    const order = await addOnTheWay(customer.id, driver, admin.id);

    const data = await work(driver);
    assert.deepEqual([data.state, data.trip, data.orders.map(({ attemptId }) => attemptId)], ["ON_THE_WAY", null, [order.attemptId]]);
    assert.equal((await openOrder(driver, order.attemptId)).status, 200);
    assert.equal((await deliver(driver, order.attemptId)).status, 200);
    assert.deepEqual(await stateOf(driver), ["AVAILABLE", true]);
    assert.equal(await prisma.deliveryTrip.count({ where: { driverId: driver.id } }), 0);
});
