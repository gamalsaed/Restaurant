// Moving deliveries to another driver after they left, for a breakdown or an accident
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import pg from "pg";
import { addDriver, addOnTheWay, deliver, fail, get, openOrder } from "./driver.helpers.mjs";
import { orderAction, prisma, signUp } from "./helpers.mjs";
import { stop } from "./setup.mjs";
import {
    addAdmin, addDispatchedTrip, addReadyOrder, addTrip, assign, checkInvariants, dispatch, moneyOf, refused,
    replaceAll, replaceOne, statusOf, told, tripOf, withdraw,
} from "./trip.helpers.mjs";

let admin, customer;
before(async () => {
    [admin, customer] = [await addAdmin(), await signUp()];
});
after(() => stop(prisma));

const ok = async (request) => {
    const response = await request;
    assert.equal(response.status, 200, JSON.stringify(response.data));
    return response.data.data ?? response.data;
};
const work = (driver) => ok(get("orders", driver));
const tripsOf = (driver) => prisma.deliveryTrip.findMany({ where: { driverId: driver.id } });
const activeOf = (order) => prisma.deliveryAttempt.findFirst({ where: { orderId: order.id, status: "ASSIGNED" } });
const rowsOf = async (order) =>
    JSON.stringify(await Promise.all([
        prisma.order.findUnique({ where: { id: order.id } }),
        prisma.deliveryAttempt.findMany({ where: { orderId: order.id }, orderBy: { id: "asc" } }),
        prisma.orderEvent.findMany({ where: { orderId: order.id }, orderBy: { id: "asc" } }),
        prisma.notification.findMany({ where: { event: { orderId: order.id } }, orderBy: { id: "asc" } }),
    ]));

test("one order moves, then all the rest, and each driver's cash follows", async () => {
    const [a, b, c] = [await addDriver(), await addDriver(), await addDriver()];
    const trip = await addDispatchedTrip(admin, customer.id, a, [100, 200, 300, 400]);
    const [first, second, third, fourth] = trip.orders;
    await ok(deliver(a, first.attemptId));
    assert.equal((await work(a)).trip.remainingCash, "900.00");
    const delivered = await rowsOf(first);
    const money = await moneyOf(trip.orders);

    const one = await ok(replaceOne(admin, second, b.id));

    assert.equal((await work(a)).trip.remainingCash, "700.00");
    assert.equal((await work(b)).trip.remainingCash, "200.00");

    const all = await ok(replaceAll(admin, third, c.id, [third.attemptId, fourth.attemptId]));

    assert.deepEqual(all.transferredOrders.map(({ id }) => id), [third.id, fourth.id]);
    assert.equal((await tripOf(trip.id)).status, "COMPLETED");
    assert.deepEqual((await tripsOf(c)).map(({ id, status }) => [id, status]), [[all.deliveryAttempt.tripId, "ON_THE_WAY"]]);
    const taken = await work(c);
    assert.deepEqual([taken.trip.remaining, taken.trip.remainingCash, taken.orders.length], [2, "700.00", 2]);
    assert.equal(await rowsOf(first), delivered);
    assert.deepEqual(await moneyOf(trip.orders), money);
    assert.deepEqual(await statusOf(trip.orders), ["DELIVERED", "OUT_FOR_DELIVERY", "OUT_FOR_DELIVERY", "OUT_FOR_DELIVERY"]);

    // The old driver has nothing left, and can't open or end what moved
    const old = await work(a);
    assert.deepEqual([old.state, old.trip, old.orders], ["AVAILABLE", null, []]);
    for (const { attemptId } of [second, third, fourth]) {
        assert.equal((await openOrder(a, attemptId)).status, 404);
        await refused(() => deliver(a, attemptId), 409, "DELIVERY_ATTEMPT_CHANGED");
        await refused(() => fail(a, attemptId), 409, "DELIVERY_ATTEMPT_CHANGED");
    }

    // The new drivers open and finish them
    assert.equal((await openOrder(b, one.deliveryAttempt.id)).status, 200);
    await ok(deliver(b, one.deliveryAttempt.id));
    for (const { attemptId } of all.transferredOrders) await ok(deliver(c, attemptId));
    assert.equal((await tripOf(all.deliveryAttempt.tripId)).status, "COMPLETED");
    assert.deepEqual(await statusOf(trip.orders), ["DELIVERED", "DELIVERED", "DELIVERED", "DELIVERED"]);
    await checkInvariants();
});

test("replacing one order leaves the rest of the trip alone, and keeps the history", async () => {
    const [a, b] = [await addDriver(), await addDriver()];
    const trip = await addDispatchedTrip(admin, customer.id, a, [100, 200]);
    const [moved, kept] = trip.orders;
    const untouched = await rowsOf(kept);
    const told0 = await told([moved]);
    const money = await moneyOf(trip.orders);

    const result = await ok(replaceOne(admin, moved, b.id, { reason: "Broken bike" }));

    const { tripId, id: attemptId } = result.deliveryAttempt;
    assert.notEqual(tripId, trip.id);
    assert.deepEqual([result.status, result.previousDriverId, result.deliveryAttempt.attemptNumber], ["OUT_FOR_DELIVERY", a.id, 2]);
    assert.deepEqual(result.transferredOrders.map(({ id, attemptId }) => [id, attemptId]), [[moved.id, attemptId]]);
    const created = await tripOf(tripId);
    assert.deepEqual([created.driverId, created.status, created.createdById, created.dispatchedById], [b.id, "ON_THE_WAY", admin.id, admin.id]);
    assert.ok(created.dispatchedAt);
    const original = await prisma.deliveryAttempt.findUnique({ where: { id: moved.attemptId } });
    assert.deepEqual([original.status, original.driverId, original.tripId, original.attemptNumber], ["CANCELLED", a.id, trip.id, 1]);
    assert.ok(original.completedAt);
    assert.equal((await tripOf(trip.id)).status, "ON_THE_WAY");
    assert.equal(await rowsOf(kept), untouched);
    assert.deepEqual(await moneyOf(trip.orders), money);

    const event = await prisma.orderEvent.findUnique({ where: { id: result.eventId } });
    assert.deepEqual([event.action, event.fromStatus, event.toStatus, event.reason], ["REASSIGNED", "OUT_FOR_DELIVERY", "OUT_FOR_DELIVERY", "Broken bike"]);
    assert.deepEqual((await told([moved])).filter((line) => !told0.includes(line)), [
        `ASSIGNMENT_CANCELLED ${a.id} ${moved.id}`, `ASSIGNMENT_UPDATED ${customer.id} ${moved.id}`, `DRIVER_ASSIGNED ${b.id} ${moved.id}`,
    ]);
    await checkInvariants();
});

test("moving the last order closes the old trip", async () => {
    const [a, b] = [await addDriver(), await addDriver()];
    const trip = await addDispatchedTrip(admin, customer.id, a, [100]);

    await ok(replaceOne(admin, trip.orders[0], b.id));

    assert.equal((await tripOf(trip.id)).status, "COMPLETED");
    await checkInvariants();
});

test("moving all keeps finished orders and the old driver's switch, and continues each order's numbers", async () => {
    const [a, b, earlier] = [await addDriver(), await addDriver(), await addDriver()];
    // This one was given to someone else and taken back first, so its numbers are further along
    const returned = await addReadyOrder(customer.id, 100);
    const { data } = await assign(admin, returned.id, earlier.id);
    const { id: attemptId, tripId } = data.data.deliveryAttempt;
    await ok(withdraw(admin, { ...returned, attemptId, tripId }));

    const trip = await addTrip(admin, customer.id, a, [100, 100, 100]);
    const again = (await ok(assign(admin, returned.id, a.id))).deliveryAttempt;
    const attemptIds = [...trip.attemptIds, again.id];
    await ok(dispatch(admin, trip.id, attemptIds));
    const [delivered, failed, open] = trip.orders;
    await ok(deliver(a, delivered.attemptId));
    await ok(fail(a, failed.attemptId));
    await prisma.driverProfile.update({ where: { userId: a.id }, data: { isAvailable: false } });
    const done = [await rowsOf(delivered), await rowsOf(failed)];

    const result = await ok(replaceAll(admin, open, b.id, [open.attemptId, again.id]));

    assert.deepEqual(result.transferredOrders.map(({ id }) => id), [returned.id, open.id]);
    const numbers = await Promise.all([returned, open].map(async (order) => (await activeOf(order)).attemptNumber));
    assert.deepEqual(numbers, [3, 2]);
    assert.deepEqual([await rowsOf(delivered), await rowsOf(failed)], done);
    assert.equal((await prisma.driverProfile.findUnique({ where: { userId: a.id } })).isAvailable, false);
    assert.equal((await tripOf(trip.id)).status, "COMPLETED");
    assert.equal((await tripsOf(b)).length, 1);
    await checkInvariants();
});

test("moving all needs exactly the deliveries that are still in the trip", async () => {
    const [a, b] = [await addDriver(), await addDriver()];
    const trip = await addDispatchedTrip(admin, customer.id, a, [100, 200, 300]);
    const foreign = await addDispatchedTrip(admin, customer.id, await addDriver(), [100]);
    const [first, second, third] = trip.attemptIds;
    const move = (expected, order = trip.orders[0]) => () => replaceAll(admin, order, b.id, expected);

    for (const expected of [
        [first, second], [first, second, foreign.attemptIds[0]], [first, second, third, foreign.attemptIds[0]],
        [first, first, second], [first, second, third, third], [first, second, "missing"],
    ]) {
        await refused(move(expected), 409, "TRIP_CHANGED");
    }
    await refused(move([], trip.orders[0]), 400);
    // A delivery that ended after the admin looked
    await ok(deliver(a, third));
    await refused(move(trip.attemptIds), 409, "TRIP_CHANGED");
    await ok(replaceAll(admin, trip.orders[0], b.id, [first, second]));
    // The same request again, from the same old page
    await refused(move([first, second]), 409, "DELIVERY_ATTEMPT_CHANGED");
    await checkInvariants();
});

test("only a free driver can take over", async () => {
    const a = await addDriver();
    const trip = await addDispatchedTrip(admin, customer.id, a, [100, 200]);
    const [order] = trip.orders;
    const preparing = await addDriver();
    await addTrip(admin, customer.id, preparing, [100]);
    const onTheWay = await addDriver();
    await addDispatchedTrip(admin, customer.id, onTheWay, [100]);
    const legacy = await addDriver();
    await addOnTheWay(customer.id, legacy, admin.id);

    for (const [driver, code] of [
        [a, "DRIVER_ALREADY_ASSIGNED"],
        [preparing, "DRIVER_BUSY"],
        [onTheWay, "DRIVER_BUSY"],
        [legacy, "DRIVER_BUSY"],
        [await addDriver({}, { isAvailable: false }), "DRIVER_UNAVAILABLE"],
        [await addDriver({ banned: true }), "DRIVER_NOT_ELIGIBLE"],
    ]) {
        await refused(() => replaceOne(admin, order, driver.id), 409, code);
        await refused(() => replaceAll(admin, order, driver.id, trip.attemptIds), 409, code);
    }
    await checkInvariants();
});

test("if one write fails, no order moves", async (t) => {
    t.mock.method(console, "error", () => {});
    const [a, b] = [await addDriver(), await addDriver()];
    const trip = await addDispatchedTrip(admin, customer.id, a, [100, 200]);
    const move = () => replaceAll(admin, trip.orders[0], b.id, trip.attemptIds);

    for (const [table, check] of [["OrderEvent", `"action" <> 'REASSIGNED'`], ["Notification", `"type" <> 'ASSIGNMENT_UPDATED'`]]) {
        await prisma.$executeRawUnsafe(`ALTER TABLE "${table}" ADD CONSTRAINT "broken" CHECK (${check}) NOT VALID`);
        await refused(move, 500);
        await prisma.$executeRawUnsafe(`ALTER TABLE "${table}" DROP CONSTRAINT "broken"`);
    }

    await ok(move());
    await checkInvariants();
});

// Each order used to add its own queries, which a long trip can't fit into a transaction's time
test("moving more orders doesn't take more queries", async (t) => {
    let queries = 0;
    const { query } = pg.Client.prototype;
    const moveTrip = async (totals) => {
        const trip = await addDispatchedTrip(admin, customer.id, await addDriver(), totals);
        const next = await addDriver();
        const mock = t.mock.method(pg.Client.prototype, "query", function (...args) {
            queries++;
            return query.apply(this, args);
        });
        queries = 0;
        await ok(replaceAll(admin, trip.orders[0], next.id, trip.attemptIds));
        mock.mock.restore();
        return queries;
    };

    assert.equal(await moveTrip([100, 100, 100, 100, 100, 100]), await moveTrip([100, 100]));
});

test("a delivery from before trips is still replaced the old way", async () => {
    const [a, b] = [await addDriver(), await addDriver()];
    const order = await addOnTheWay(customer.id, a, admin.id);

    await refused(() => replaceAll(admin, order, b.id, [order.attemptId]), 409, "TRIP_CHANGED");
    const result = await ok(replaceOne(admin, order, b.id));

    assert.equal("tripId" in result.deliveryAttempt, false);
    assert.equal("transferredOrders" in result, false);
    assert.equal((await activeOf(order)).tripId, null);
    assert.equal(await prisma.deliveryTrip.count({ where: { driverId: b.id } }), 0);
    await ok(deliver(b, result.deliveryAttempt.id));
});

test("trying a failed delivery again doesn't touch the trip it was in", async () => {
    const [a, b] = [await addDriver(), await addDriver()];
    const trip = await addDispatchedTrip(admin, customer.id, a, [100, 200]);
    const [failed, waiting] = trip.orders;
    await ok(fail(a, failed.attemptId));
    const untouched = await rowsOf(waiting);
    const retry = (driverId) =>
        orderAction("reassign", failed.id, { headers: admin.cookie, body: { driverId, expectedAttemptId: failed.attemptId } });

    // The first driver is still out with the other order
    await refused(() => retry(a.id), 409, "DRIVER_BUSY");
    const { deliveryAttempt } = await ok(retry(b.id));

    assert.equal("tripId" in deliveryAttempt, false);
    assert.deepEqual([(await activeOf(failed)).tripId, (await tripOf(trip.id)).status], [null, "ON_THE_WAY"]);
    assert.equal(await rowsOf(waiting), untouched);
    await ok(deliver(b, deliveryAttempt.id));
    await ok(deliver(a, waiting.attemptId));
    assert.equal((await tripOf(trip.id)).status, "COMPLETED");
    await checkInvariants();
});
