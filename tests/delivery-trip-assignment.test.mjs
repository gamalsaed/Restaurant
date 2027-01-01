import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { addDriver, addOnTheWay, get } from "./driver.helpers.mjs";
import { orderAction, prisma, signUp } from "./helpers.mjs";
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

const give = async (order, driver) => {
    const response = await assign(admin, order.id, driver.id);
    assert.equal(response.status, 200, JSON.stringify(response.data));
    return response.data.data;
};

test("the first order starts a trip that hasn't left, and more orders join it", async () => {
    const driver = await addDriver();
    const orders = [];
    for (const total of [100, 200, 300]) orders.push(await addReadyOrder(customer.id, total));
    const money = await moneyOf(orders);

    const results = [];
    for (const order of orders) results.push(await give(order, driver));

    const [tripId] = results.map(({ deliveryAttempt }) => deliveryAttempt.tripId);
    assert.ok(results.every(({ status, deliveryAttempt }) => status === "IN_PROGRESS" && deliveryAttempt.tripId === tripId));
    const trip = await tripOf(tripId);
    assert.deepEqual([trip.driverId, trip.status, trip.createdById, trip.dispatchedAt, trip.dispatchedById], [driver.id, "PREPARING", admin.id, null, null]);
    assert.equal(await prisma.deliveryTrip.count({ where: { driverId: driver.id } }), 1);
    assert.deepEqual(await statusOf(orders), ["IN_PROGRESS", "IN_PROGRESS", "IN_PROGRESS"]);
    for (const order of orders) {
        const attempts = await prisma.deliveryAttempt.findMany({ where: { orderId: order.id } });
        assert.deepEqual(attempts.map(({ status, driverId, attemptNumber }) => [status, driverId, attemptNumber]), [["ASSIGNED", driver.id, 1]]);
        const events = await prisma.orderEvent.findMany({ where: { orderId: order.id } });
        assert.deepEqual(events.map(({ action, fromStatus, toStatus, actorId }) => [action, fromStatus, toStatus, actorId]), [["ASSIGNED", "IN_PROGRESS", "IN_PROGRESS", admin.id]]);
    }
    assert.deepEqual(await moneyOf(orders), money);
    await checkInvariants();
});

test("until Go nobody is told, and the customer sees no driver", async () => {
    const driver = await addDriver({ name: "Karim Driver", phoneNumber: "01055501234" });
    const { orders, attemptIds } = await addTrip(admin, customer.id, driver, [100, 200]);

    assert.deepEqual(await told(orders), []);
    assert.equal((await get("notifications", driver)).data.unreadCount, 0);
    const details = await getCustomerOrderDetails(customer.id, orders[0].id);
    assert.deepEqual([details.status, "driver" in details, "currentDriver" in details, details.statusHistory], ["IN_PROGRESS", false, false, []]);
    assert.equal(JSON.stringify(details).includes("Karim Driver"), false);

    // The driver knows that orders wait, not whose or where
    const { data } = await get("orders", driver);
    assert.deepEqual([data.state, data.orders, data.trip.status, data.trip.remaining, data.trip.remainingCash, data.trip.dispatchedAt], ["PREPARING", [], "PREPARING", 2, null, null]);
    for (const secret of [...attemptIds, "01112223334", "12 Test Street"]) assert.equal(JSON.stringify(data).includes(secret), false, secret);
});

test("each driver keeps a trip of their own", async () => {
    const [first, second] = [await addDriver(), await addDriver()];
    const one = await addTrip(admin, customer.id, first, [100]);
    const two = await addTrip(admin, customer.id, second, [100]);
    const more = await addTrip(admin, customer.id, first, [100]);

    assert.equal(more.id, one.id);
    assert.notEqual(two.id, one.id);
    assert.equal((await tripOf(two.id)).driverId, second.id);
    await checkInvariants();
});

test("an order that has a driver can't be given again, to them or to another", async () => {
    const [driver, other] = [await addDriver(), await addDriver()];
    const { orders: [order] } = await addTrip(admin, customer.id, driver, [100]);
    for (const { id } of [driver, other]) await refused(() => assign(admin, order.id, id), 409, "ORDER_STATE_CONFLICT");
});

test("drivers who can't take orders are refused, and nothing is saved", async () => {
    const order = await addReadyOrder(customer.id);
    const onTheWay = await addDriver();
    await addDispatchedTrip(admin, customer.id, onTheWay, [100]);
    const legacy = await addDriver();
    await addOnTheWay(customer.id, legacy, admin.id);

    for (const [driver, code] of [
        [await addDriver({}, { isAvailable: false }), "DRIVER_UNAVAILABLE"],
        [await addDriver({ banned: true }), "DRIVER_NOT_ELIGIBLE"],
        [await addDriver({ archivedAt: new Date() }), "DRIVER_NOT_ELIGIBLE"],
        [onTheWay, "DRIVER_BUSY"],
        [legacy, "DRIVER_BUSY"],
    ]) {
        await refused(() => assign(admin, order.id, driver.id), 409, code);
    }
    // An account without a driver profile isn't a driver at all
    await refused(() => assign(admin, order.id, customer.id), 404);
    assert.deepEqual(await statusOf([order]), ["IN_PROGRESS"]);
    await checkInvariants();
});

test("only staff who handle orders can assign, preview, send out or withdraw", async () => {
    const driver = await addDriver();
    const trip = await addTrip(admin, customer.id, driver, [100]);
    const [order] = trip.orders;
    const free = await addReadyOrder(customer.id);
    const { cookie } = admin.cookie;

    const writes = [
        (headers) => orderAction("assign", free.id, { headers, body: { driverId: driver.id } }),
        (headers) => dispatch(admin, trip.id, trip.attemptIds, { headers }),
        (headers) => withdraw(admin, order, {}, { headers }),
    ];
    const reads = [(headers) => getTrip(admin, trip.id, { headers })];
    for (const request of [...writes, ...reads]) {
        await refused(() => request({}), 401);
        await refused(() => request({ authorization: "Bearer made-up" }), 401);
        for (const user of [customer, driver, await signUp({ role: "admin", banned: true })]) {
            await refused(() => request(user.cookie), 403);
        }
    }
    // A cookie sent by another site changes nothing
    for (const write of writes) await refused(() => write({ cookie, origin: "https://evil.example" }), 403);
    // A mobile app sends the token alone
    assert.equal((await getTrip(admin, trip.id, { headers: admin.bearer })).status, 200);
    assert.equal((await dispatch(admin, trip.id, trip.attemptIds, { headers: admin.bearer })).status, 200);
});
