// Requests about the same trip that arrive together, and writes that fail half way.
// PGlite gives the app one connection, so there the database takes the requests one after the other.
// Only a run against a real Postgres tests the row locks: TEST_DATABASE_URL, see PROJECT_STATUS.md
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { addDriver, deliver, fail, get } from "./driver.helpers.mjs";
import { prisma, signUp } from "./helpers.mjs";
import { stop } from "./setup.mjs";
import {
    addAdmin, addDispatchedTrip, addReadyOrder, addTrip, assign, checkInvariants, dispatch, moneyOf, refused,
    replaceAll, replaceOne, statusOf, tripOf, withdraw,
} from "./trip.helpers.mjs";

const rounds = 4;
let admin, admin2, customer;
before(async () => {
    [admin, admin2, customer] = [await addAdmin(), await addAdmin(), await signUp()];
});
after(() => stop(prisma));

// Sends both together, taking turns at which one goes first. The answers come back in the order given
async function together(turn, first, second) {
    const results = await Promise.all(turn % 2 ? [second(), first()] : [first(), second()]);
    if (turn % 2) results.reverse();
    return results.map(({ status, data }) => (status === 200 ? 200 : (data?.code ?? status)));
}
const oneOf = (result, codes) => assert.ok(codes.includes(result), `${result} is not one of ${codes}`);
const events = (orders, action) =>
    prisma.orderEvent.count({ where: { action, orderId: { in: orders.map(({ id }) => id) } } });
const cashOf = async (driver) => (await get("orders", driver)).data.trip?.remainingCash ?? "0.00";

test("two admins assign the same order: one gets through", async () => {
    for (let turn = 0; turn < rounds; turn++) {
        const [karim, sami] = [await addDriver(), await addDriver()];
        const order = await addReadyOrder(customer.id);
        const results = await together(turn, () => assign(admin, order.id, karim.id), () => assign(admin2, order.id, sami.id));

        assert.deepEqual(results.map(String).sort(), ["200", "ORDER_STATE_CONFLICT"]);
        assert.equal(await prisma.deliveryAttempt.count({ where: { orderId: order.id } }), 1);
        // The one who lost was left without an empty trip
        assert.equal(await prisma.deliveryTrip.count({ where: { driverId: { in: [karim.id, sami.id] } } }), 1);
        await checkInvariants();
    }
});

test("two admins give one free driver two orders: both join one trip", async () => {
    for (let turn = 0; turn < rounds; turn++) {
        const driver = await addDriver();
        const [one, two] = [await addReadyOrder(customer.id), await addReadyOrder(customer.id)];
        const results = await together(turn, () => assign(admin, one.id, driver.id), () => assign(admin2, two.id, driver.id));

        assert.deepEqual(results, [200, 200]);
        assert.equal(await prisma.deliveryTrip.count({ where: { driverId: driver.id } }), 1);
        await checkInvariants();
    }
});

test("two admins send out the same trip: it leaves once", async () => {
    for (let turn = 0; turn < rounds; turn++) {
        const trip = await addTrip(admin, customer.id, await addDriver(), [100, 200]);
        const results = await together(turn, () => dispatch(admin, trip.id, trip.attemptIds), () => dispatch(admin2, trip.id, trip.attemptIds));

        assert.deepEqual(results.map(String).sort(), ["200", "TRIP_NOT_PREPARING"]);
        assert.equal(await events(trip.orders, "DISPATCHED"), 2);
        await checkInvariants();
    }
});

test("an order added while the trip is sent out either waits or stops Go", async () => {
    for (let turn = 0; turn < rounds; turn++) {
        const driver = await addDriver();
        const trip = await addTrip(admin, customer.id, driver, [100]);
        const extra = await addReadyOrder(customer.id);
        const [added, sent] = await together(turn, () => assign(admin, extra.id, driver.id), () => dispatch(admin2, trip.id, trip.attemptIds));

        // Never both: that would send out an order nobody reviewed
        if (sent === 200) assert.equal(added, "DRIVER_BUSY");
        else assert.deepEqual([added, sent], [200, "TRIP_CHANGED"]);
        assert.deepEqual(await statusOf([extra]), ["IN_PROGRESS"]);
        await checkInvariants();
    }
});

test("an order withdrawn while the trip is sent out either leaves or stays", async () => {
    for (let turn = 0; turn < rounds; turn++) {
        const trip = await addTrip(admin, customer.id, await addDriver(), [100, 200]);
        const [order] = trip.orders;
        const [withdrawn, sent] = await together(turn, () => withdraw(admin, order), () => dispatch(admin2, trip.id, trip.attemptIds));

        if (sent === 200) oneOf(withdrawn, ["INVALID_ORDER_TRANSITION", "ORDER_STATE_CONFLICT", "TRIP_NOT_PREPARING"]);
        else assert.deepEqual([withdrawn, sent], [200, "TRIP_CHANGED"]);
        assert.deepEqual(await statusOf([order]), [sent === 200 ? "OUT_FOR_DELIVERY" : "IN_PROGRESS"]);
        await checkInvariants();
    }
});

for (const [name, end, status] of [["delivery", deliver, "DELIVERED"], ["failure", fail, "FAILED_DELIVERY"]]) {
    test(`a replacement during a ${name}: the order ends with one driver only`, async () => {
        for (let turn = 0; turn < rounds; turn++) {
            const [from, to] = [await addDriver(), await addDriver()];
            const trip = await addDispatchedTrip(admin, customer.id, from, [100, 200]);
            const [order] = trip.orders;
            const [moved, ended] = await together(turn, () => replaceOne(admin, order, to.id), () => end(from, order.attemptId));

            if (moved === 200) oneOf(ended, ["DELIVERY_ATTEMPT_CHANGED"]);
            else {
                assert.equal(ended, 200);
                oneOf(moved, ["INVALID_ORDER_TRANSITION", "ORDER_STATE_CONFLICT", "DELIVERY_ATTEMPT_CHANGED"]);
            }
            assert.deepEqual(await statusOf([order]), [moved === 200 ? "OUT_FOR_DELIVERY" : status]);
            await checkInvariants();
        }
    });

    test(`moving the whole trip during a ${name} of another order in it`, async () => {
        for (let turn = 0; turn < rounds; turn++) {
            const [from, to] = [await addDriver(), await addDriver()];
            const trip = await addDispatchedTrip(admin, customer.id, from, [100, 200]);
            const [first, second] = trip.orders;
            const [moved, ended] = await together(turn, () => replaceAll(admin, first, to.id, trip.attemptIds), () => end(from, second.attemptId));

            if (moved === 200) {
                assert.equal(ended, "DELIVERY_ATTEMPT_CHANGED");
                assert.deepEqual(await statusOf(trip.orders), ["OUT_FOR_DELIVERY", "OUT_FOR_DELIVERY"]);
            } else {
                // All or nothing: the first order didn't move either
                assert.equal(ended, 200);
                oneOf(moved, ["TRIP_CHANGED", "ORDER_STATE_CONFLICT"]);
                assert.deepEqual(await statusOf(trip.orders), ["OUT_FOR_DELIVERY", status]);
                assert.equal(await prisma.deliveryTrip.count({ where: { driverId: to.id } }), 0);
            }
            await checkInvariants();
        }
    });
}

test("two replacements to the same driver: one gets through", async () => {
    for (let turn = 0; turn < rounds; turn++) {
        const [first, second, to] = [await addDriver(), await addDriver(), await addDriver()];
        const one = await addDispatchedTrip(admin, customer.id, first, [100, 200]);
        const two = await addDispatchedTrip(admin, customer.id, second, [300]);
        const results = await together(
            turn,
            () => replaceAll(admin, one.orders[0], to.id, one.attemptIds),
            () => replaceOne(admin2, two.orders[0], to.id),
        );

        assert.deepEqual(results.map(String).sort(), ["200", "DRIVER_BUSY"]);
        assert.equal(await prisma.deliveryTrip.count({ where: { driverId: to.id } }), 1);
        await checkInvariants();
    }
});

test("a replacement submitted twice moves the orders once", async () => {
    for (let turn = 0; turn < rounds; turn++) {
        const [from, to] = [await addDriver(), await addDriver()];
        const trip = await addDispatchedTrip(admin, customer.id, from, [100, 200]);
        const money = await moneyOf(trip.orders);
        const move = () => replaceAll(admin, trip.orders[0], to.id, trip.attemptIds);
        const results = await together(turn, move, move);

        assert.deepEqual(results.map(String).sort(), ["200", "DELIVERY_ATTEMPT_CHANGED"]);
        assert.equal(await events(trip.orders, "REASSIGNED"), 2);
        assert.deepEqual([await cashOf(from), await cashOf(to)], ["0.00", "300.00"]);
        assert.deepEqual(await moneyOf(trip.orders), money);
        await checkInvariants();
    }
});

test("the last two orders of a trip end together, and the trip ends", async () => {
    for (let turn = 0; turn < rounds; turn++) {
        const driver = await addDriver();
        const trip = await addDispatchedTrip(admin, customer.id, driver, [100, 200]);
        const results = await together(turn, () => deliver(driver, trip.attemptIds[0]), () => fail(driver, trip.attemptIds[1]));

        assert.deepEqual(results, [200, 200]);
        assert.equal((await tripOf(trip.id)).status, "COMPLETED");
        await checkInvariants();
    }
});

// One row can't be written, so everything written before it in the transaction has to go too
const whileBroken = async (table, check, run) => {
    await prisma.$executeRawUnsafe(`ALTER TABLE "${table}" ADD CONSTRAINT "broken" CHECK (${check}) NOT VALID`);
    try {
        await run();
    } finally {
        await prisma.$executeRawUnsafe(`ALTER TABLE "${table}" DROP CONSTRAINT "broken"`);
    }
};

test("a failed event leaves no trip, assignment or withdrawal behind", async (t) => {
    t.mock.method(console, "error", () => {});
    const driver = await addDriver();
    const order = await addReadyOrder(customer.id);

    await whileBroken("OrderEvent", `"action" <> 'ASSIGNED'`, () => refused(() => assign(admin, order.id, driver.id), 500));
    assert.equal(await prisma.deliveryTrip.count({ where: { driverId: driver.id } }), 0);

    const trip = await addTrip(admin, customer.id, driver, [100]);
    await whileBroken("OrderEvent", `"action" <> 'ASSIGNMENT_CANCELLED'`, () => refused(() => withdraw(admin, trip.orders[0]), 500));
    await checkInvariants();
});

test("a failed notification doesn't record a delivery or end the trip", async (t) => {
    t.mock.method(console, "error", () => {});
    const driver = await addDriver();
    const trip = await addDispatchedTrip(admin, customer.id, driver, [100]);

    await whileBroken("Notification", `"type" <> 'ORDER_DELIVERED'`, () => refused(() => deliver(driver, trip.attemptIds[0]), 500));

    assert.equal((await tripOf(trip.id)).status, "ON_THE_WAY");
    assert.equal((await deliver(driver, trip.attemptIds[0])).status, 200);
    await checkInvariants();
});
