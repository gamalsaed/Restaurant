import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { addDriver, addOnTheWay, get } from "./driver.helpers.mjs";
import { adminOrders, prisma, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";
import {
    addAdmin, addDispatchedTrip, addReadyOrder, addTrip, assign, checkInvariants, dispatch, getTrip,
    moneyOf, refused, statusOf, told, tripOf, withdraw,
} from "./trip.helpers.mjs";

const { getCustomerOrderDetails } = await load("shared/_services/customer-order.service.ts");

let admin, customer;
before(async () => {
    [admin, customer] = [await addAdmin(), await signUp()];
});
after(() => stop(prisma));

const preview = async (tripId) => {
    const response = await getTrip(admin, tripId);
    assert.equal(response.status, 200, JSON.stringify(response.data));
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    return response.data.data;
};
const give = async (order, driver) => {
    const response = await assign(admin, order.id, driver.id);
    assert.equal(response.status, 200, JSON.stringify(response.data));
    const { id: attemptId, tripId } = response.data.data.deliveryAttempt;
    return { ...order, attemptId, tripId };
};
const dispatchEvents = (orders) =>
    prisma.orderEvent.findMany({ where: { action: "DISPATCHED", orderId: { in: orders.map(({ id }) => id) } } });

test("Go sends out a trip with one order", async () => {
    const driver = await addDriver({ name: "Karim Driver", phoneNumber: "01055501234" });
    const trip = await addTrip(admin, customer.id, driver, [150]);
    const [order] = trip.orders;
    const money = await moneyOf(trip.orders);

    const { status, data } = await dispatch(admin, trip.id, trip.attemptIds);

    assert.equal(status, 200, JSON.stringify(data));
    const { dispatchedAt, orders: [{ eventId, ...sent }], ...rest } = data.data;
    assert.deepEqual(rest, { id: trip.id, status: "ON_THE_WAY", driverId: driver.id });
    assert.deepEqual(sent, { id: order.id, number: order.number, attemptId: order.attemptId, status: "OUT_FOR_DELIVERY" });

    const saved = await tripOf(trip.id);
    assert.deepEqual([saved.status, saved.dispatchedById, saved.dispatchedAt.toISOString()], ["ON_THE_WAY", admin.id, dispatchedAt]);
    assert.deepEqual(await statusOf(trip.orders), ["OUT_FOR_DELIVERY"]);
    const events = await dispatchEvents(trip.orders);
    assert.deepEqual(events.map(({ id, fromStatus, toStatus, actorId, createdAt }) => [id, fromStatus, toStatus, actorId, createdAt.toISOString()]),
        [[eventId, "IN_PROGRESS", "OUT_FOR_DELIVERY", admin.id, dispatchedAt]]);
    assert.deepEqual(await told(trip.orders), [`DRIVER_ASSIGNED ${driver.id} ${order.id}`, `ORDER_OUT_FOR_DELIVERY ${customer.id} ${order.id}`]);
    assert.deepEqual(await moneyOf(trip.orders), money);
    assert.deepEqual((await getCustomerOrderDetails(customer.id, order.id)).driver, { name: "Karim Driver", phone: "01055501234" });
    await checkInvariants();
});

test("Go sends out several orders together, also a guest's and a paid one", async () => {
    const driver = await addDriver();
    const own = await give(await addReadyOrder(customer.id, 100), driver);
    const owner = await prisma.guest.create({
        data: {
            name: "Mona Customer",
            phoneNumber: "01112223334",
        },
    });
    const guest = await give(
        await addReadyOrder(null, 200, {
            guestId: owner.id,
            source: "PHONE",
            operatorId: admin.id,
        }),
        driver,
    );
    const paid = await give(await addReadyOrder(customer.id, 300, { paymentStatus: "COLLECTED" }), driver);
    const orders = [own, guest, paid];
    const attemptIds = orders.map(({ attemptId }) => attemptId);

    const reviewed = await preview(own.tripId);
    assert.deepEqual([reviewed.status, reviewed.orderCount, reviewed.totalCashToCollect, reviewed.dispatchBlocker], ["PREPARING", 3, "300.00", null]);
    assert.deepEqual(reviewed.driver.id, driver.id);
    assert.deepEqual(reviewed.orders.map(({ attemptId, total, cashToCollect }) => [attemptId, total, cashToCollect]), [
        [own.attemptId, "100.00", "100.00"], [guest.attemptId, "200.00", "200.00"], [paid.attemptId, "300.00", "0.00"],
    ]);

    // The order of the ids doesn't matter
    const { status, data } = await dispatch(admin, own.tripId, [...attemptIds].reverse());

    assert.equal(status, 200, JSON.stringify(data));
    assert.deepEqual(data.data.orders.map(({ id }) => id), orders.map(({ id }) => id));
    assert.deepEqual(await statusOf(orders), ["OUT_FOR_DELIVERY", "OUT_FOR_DELIVERY", "OUT_FOR_DELIVERY"]);
    assert.equal((await dispatchEvents(orders)).length, 3);
    assert.deepEqual(await told(orders), [
        ...orders.map(({ id }) => `DRIVER_ASSIGNED ${driver.id} ${id}`),
        ...[own, paid].map(({ id }) => `ORDER_OUT_FOR_DELIVERY ${customer.id} ${id}`),
    ].sort());
    const { data: work } = await get("orders", driver);
    assert.deepEqual([work.state, work.orders.length, work.trip.orderCount, work.trip.remaining, work.trip.remainingCash], ["ON_THE_WAY", 3, 3, 3, "300.00"]);
    await checkInvariants();
});

test("the preview has every order of the trip, also one older than the board shows", async () => {
    const driver = await addDriver();
    const old = await give(await addReadyOrder(customer.id, 100, { createdAt: new Date(Date.now() - 48 * 3600_000) }), driver);
    const fresh = await give(await addReadyOrder(customer.id, 100), driver);

    const board = await adminOrders("?status=IN_PROGRESS&createdWithin=24h&limit=100", { headers: admin.cookie });
    const shown = board.data.data.map(({ id }) => id);
    assert.deepEqual([shown.includes(old.id), shown.includes(fresh.id)], [false, true]);
    assert.deepEqual((await preview(old.tripId)).orders.map(({ id }) => id), [old.id, fresh.id]);

    // Reviewing only what the board shows isn't enough
    await refused(() => dispatch(admin, old.tripId, [fresh.attemptId]), 409, "TRIP_CHANGED");
});

test("Go is refused when the orders aren't the ones that were reviewed", async () => {
    const driver = await addDriver();
    const trip = await addTrip(admin, customer.id, driver, [100, 200]);
    const foreign = await addTrip(admin, customer.id, await addDriver(), [100]);
    const [first, second] = trip.attemptIds;

    for (const expected of [[first], [first, foreign.attemptIds[0]], [first, second, foreign.attemptIds[0]], [first, first], [first, second, second]]) {
        await refused(() => dispatch(admin, trip.id, expected), 409, "TRIP_CHANGED");
    }
    for (const expectedAttemptIds of [[], undefined, "all"]) {
        await refused(() => dispatch(admin, trip.id, trip.attemptIds, { body: { expectedAttemptIds } }), 400);
    }
    await refused(() => dispatch(admin, trip.id, trip.attemptIds, { body: { expectedAttemptIds: trip.attemptIds, driverId: driver.id } }), 400);
    await refused(() => dispatch(admin, "missing", trip.attemptIds), 404);
    assert.equal((await getTrip(admin, "missing")).status, 404);

    // An order added after the review doesn't leave by surprise
    const added = await give(await addReadyOrder(customer.id, 100), driver);
    await refused(() => dispatch(admin, trip.id, trip.attemptIds), 409, "TRIP_CHANGED");
    // Nor does a trip that lost one
    assert.equal((await withdraw(admin, added)).status, 200);
    assert.equal((await withdraw(admin, trip.orders[1])).status, 200);
    await refused(() => dispatch(admin, trip.id, trip.attemptIds), 409, "TRIP_CHANGED");
    assert.equal((await dispatch(admin, trip.id, [first])).status, 200);
    assert.deepEqual(await statusOf([...trip.orders, added]), ["OUT_FOR_DELIVERY", "IN_PROGRESS", "IN_PROGRESS"]);
    await checkInvariants();
});

test("a second Go changes nothing, and no order can join a trip that left", async () => {
    const driver = await addDriver();
    const trip = await addDispatchedTrip(admin, customer.id, driver, [100, 200]);

    await refused(() => dispatch(admin, trip.id, trip.attemptIds), 409, "TRIP_NOT_PREPARING");
    assert.equal((await preview(trip.id)).dispatchBlocker, "TRIP_NOT_PREPARING");
    const late = await addReadyOrder(customer.id);
    await refused(() => assign(admin, late.id, driver.id), 409, "DRIVER_BUSY");
    assert.equal((await dispatchEvents(trip.orders)).length, 2);
});

test("a trip with no orders can't leave", async () => {
    const driver = await addDriver();
    // The app cancels a trip that becomes empty, so one is made by hand
    const { id } = await prisma.deliveryTrip.create({ data: { driverId: driver.id, createdById: admin.id } });

    assert.equal((await preview(id)).dispatchBlocker, "TRIP_EMPTY");
    await refused(() => dispatch(admin, id, ["any"]), 409, "TRIP_CHANGED");
    await prisma.deliveryTrip.delete({ where: { id } });
});

test("a driver who can't leave anymore is found out before anything changes", async () => {
    for (const [spoil, code] of [
        [(driver) => prisma.driverProfile.update({ where: { userId: driver.id }, data: { isAvailable: false } }), "DRIVER_UNAVAILABLE"],
        [(driver) => prisma.user.update({ where: { id: driver.id }, data: { banned: true } }), "DRIVER_NOT_ELIGIBLE"],
        [(driver) => prisma.user.update({ where: { id: driver.id }, data: { archivedAt: new Date() } }), "DRIVER_NOT_ELIGIBLE"],
        // An order outside the trip is already on the road with them
        [(driver) => addOnTheWay(customer.id, driver, admin.id), "DRIVER_BUSY"],
    ]) {
        const driver = await addDriver();
        const trip = await addTrip(admin, customer.id, driver, [100]);
        await spoil(driver);
        assert.equal((await preview(trip.id)).dispatchBlocker, code);
        await refused(() => dispatch(admin, trip.id, trip.attemptIds), 409, code);
    }
    await checkInvariants();
});

test("if one write fails, no order leaves and nobody is told", async (t) => {
    t.mock.method(console, "error", () => {});
    const trip = await addTrip(admin, customer.id, await addDriver(), [100, 200]);

    for (const [table, check] of [["OrderEvent", `"action" <> 'DISPATCHED'`], ["Notification", `"type" <> 'ORDER_OUT_FOR_DELIVERY'`]]) {
        await prisma.$executeRawUnsafe(`ALTER TABLE "${table}" ADD CONSTRAINT "broken" CHECK (${check}) NOT VALID`);
        await refused(() => dispatch(admin, trip.id, trip.attemptIds), 500);
        await prisma.$executeRawUnsafe(`ALTER TABLE "${table}" DROP CONSTRAINT "broken"`);
    }

    assert.equal((await dispatch(admin, trip.id, trip.attemptIds)).status, 200);
    await checkInvariants();
});
