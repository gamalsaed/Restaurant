import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { addDriver, get } from "./driver.helpers.mjs";
import { adminOrders, prisma, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";
import {
    addAdmin, addDispatchedTrip, addTrip, assign, checkInvariants, refused, statusOf, told, tripOf, withdraw,
} from "./trip.helpers.mjs";

const { getCustomerOrderDetails } = await load("shared/_services/customer-order.service.ts");

let admin, customer;
before(async () => {
    [admin, customer] = [await addAdmin(), await signUp()];
});
after(() => stop(prisma));

const attemptsOf = (order) =>
    prisma.deliveryAttempt.findMany({ where: { orderId: order.id }, orderBy: { attemptNumber: "asc" } });
const give = async (order, driver) => {
    const response = await assign(admin, order.id, driver.id);
    assert.equal(response.status, 200, JSON.stringify(response.data));
    const { id: attemptId, tripId, attemptNumber } = response.data.data.deliveryAttempt;
    return { ...order, attemptId, tripId, attemptNumber };
};
const remove = async (order, body) => {
    const response = await withdraw(admin, order, body);
    assert.equal(response.status, 200, JSON.stringify(response.data));
    return response.data.data;
};

test("one order leaves a waiting trip, and nothing else changes", async () => {
    const driver = await addDriver();
    const trip = await addTrip(admin, customer.id, driver, [100, 200, 300]);
    const [first, second, third] = trip.orders;
    const [before] = await attemptsOf(second);
    const others = JSON.stringify([await attemptsOf(first), await attemptsOf(third)]);
    const seen = await getCustomerOrderDetails(customer.id, second.id);

    const { eventId, updatedAt, ...result } = await remove(second, { reason: "Wrong driver" });

    assert.deepEqual(result, {
        orderId: second.id, orderNumber: second.number, status: "IN_PROGRESS", attemptId: second.attemptId,
        tripId: trip.id, driverId: driver.id, tripStatus: "PREPARING", remainingOrders: 2,
    });
    // The attempt stays as history, with its driver, trip and number
    const [after] = await attemptsOf(second);
    assert.deepEqual({ ...after, status: "ASSIGNED", completedAt: null }, before);
    assert.equal(after.status, "CANCELLED");
    assert.ok(after.completedAt);
    assert.equal(JSON.stringify([await attemptsOf(first), await attemptsOf(third)]), others);

    const event = await prisma.orderEvent.findUnique({ where: { id: eventId } });
    assert.deepEqual([event.action, event.fromStatus, event.toStatus, event.reason, event.actorId], ["ASSIGNMENT_CANCELLED", "IN_PROGRESS", "IN_PROGRESS", "Wrong driver", admin.id]);
    assert.deepEqual(await told(trip.orders), []);
    // The customer sees no new step, and nothing of the reason
    const now = await getCustomerOrderDetails(customer.id, second.id);
    assert.equal(now.updatedAt, updatedAt);
    assert.deepEqual({ ...now, updatedAt: seen.updatedAt }, seen);
    assert.equal(JSON.stringify(now).includes("Wrong driver"), false);
    assert.deepEqual(await statusOf(trip.orders), ["IN_PROGRESS", "IN_PROGRESS", "IN_PROGRESS"]);

    const { data } = await adminOrders(`?search=%23${second.number}`, { headers: admin.cookie });
    assert.deepEqual([data.data[0].driver, data.data[0].activeDelivery, data.data[0].isAssignmentWithdrawn], [null, null, true]);
    await checkInvariants();
});

test("taking out the last order cancels the trip, and the next one starts a new trip", async () => {
    const driver = await addDriver();
    const trip = await addTrip(admin, customer.id, driver, [100, 100]);

    assert.equal((await remove(trip.orders[0])).tripStatus, "PREPARING");
    const last = await remove(trip.orders[1]);

    assert.deepEqual([last.tripStatus, last.remainingOrders], ["CANCELLED", 0]);
    const saved = await tripOf(trip.id);
    assert.equal(saved.status, "CANCELLED");
    assert.ok(saved.cancelledAt);
    assert.equal((await get("me", driver)).data.state, "AVAILABLE");

    const again = await give(trip.orders[0], driver);
    assert.notEqual(again.tripId, trip.id);
    await checkInvariants();
});

test("a withdrawn order can be given again, and numbers are never used twice", async () => {
    const [first, second] = [await addDriver(), await addDriver()];
    const { orders: [order] } = await addTrip(admin, customer.id, first, [100]);

    await remove(order);
    const moved = await give(order, second);
    // The page that showed the first assignment is old now
    await refused(() => withdraw(admin, order), 409, "DELIVERY_ATTEMPT_CHANGED");
    await remove(moved);
    const back = await give(order, first);

    assert.deepEqual([moved.attemptNumber, back.attemptNumber], [2, 3]);
    assert.deepEqual((await attemptsOf(order)).map(({ status, driverId }) => [status, driverId]), [
        ["CANCELLED", first.id], ["CANCELLED", second.id], ["ASSIGNED", first.id],
    ]);
    await checkInvariants();
});

test("repeated and outdated withdrawals are refused", async () => {
    const driver = await addDriver();
    const trip = await addTrip(admin, customer.id, driver, [100, 200]);
    const [order, other] = trip.orders;

    await refused(() => withdraw(admin, order, { expectedAttemptId: other.attemptId }), 409, "DELIVERY_ATTEMPT_CHANGED");
    await refused(() => withdraw(admin, order, { expectedTripId: "another" }), 409, "DELIVERY_ATTEMPT_CHANGED");
    await refused(() => withdraw(admin, { ...order, id: "missing" }), 404);
    for (const body of [{ expectedAttemptId: undefined }, { expectedTripId: undefined }, { driverId: driver.id }, { reason: "a".repeat(501) }]) {
        await refused(() => withdraw(admin, order, body), 400);
    }
    await remove(order);
    await refused(() => withdraw(admin, order), 409, "DELIVERY_ATTEMPT_CHANGED");
});

test("an order that already left can't be withdrawn", async () => {
    const trip = await addDispatchedTrip(admin, customer.id, await addDriver(), [100]);
    await refused(() => withdraw(admin, trip.orders[0]), 409, "INVALID_ORDER_TRANSITION");
});

test("an order can be taken from a driver who can't work anymore", async () => {
    for (const spoil of [
        (driver) => prisma.driverProfile.update({ where: { userId: driver.id }, data: { isAvailable: false } }),
        (driver) => prisma.user.update({ where: { id: driver.id }, data: { banned: true } }),
    ]) {
        const driver = await addDriver();
        const trip = await addTrip(admin, customer.id, driver, [100]);
        await spoil(driver);
        assert.equal((await remove(trip.orders[0])).tripStatus, "CANCELLED");
        assert.deepEqual(await told(trip.orders), []);
    }
    await checkInvariants();
});
