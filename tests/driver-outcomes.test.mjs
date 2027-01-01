// How a delivery ends. PGlite gives the app one connection, so requests sent together run one after the other
// here. Run it with TEST_DATABASE_URL on a throwaway Postgres to test the row locks
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { addDriver, addOnTheWay, deliver, fail, get } from "./driver.helpers.mjs";
import { addOrder, adminOrderDetails, adminReport, notifications, orderAction, prisma, signUp } from "./helpers.mjs";
import { stop } from "./setup.mjs";

const rounds = 6;
let admin, admin2, customer;
before(async () => {
    admin = await signUp({ role: "admin" });
    admin2 = await signUp({ role: "admin" });
    await signUp({ role: "admin", banned: true });
    customer = await signUp();
    await prisma.restaurantSettings.create({ data: { nameAr: "Test" } });
});
beforeEach(() => prisma.restaurantSettings.updateMany({ data: { notifyDeliveryOutcome: true } }));
after(() => stop(prisma));

const read = (id) =>
    prisma.order.findUnique({
        where: { id },
        include: { attempts: { orderBy: { attemptNumber: "asc" } }, events: { orderBy: { createdAt: "asc" }, include: { notifications: true } } },
    });
const sentTo = ({ notifications }) => notifications.map(({ type, recipientId }) => `${type} ${recipientId}`).sort();
const replace = (order, driver) =>
    orderAction("replace-driver", order.id, { headers: admin.cookie, body: { driverId: driver.id, expectedAttemptId: order.attemptId } });

async function assertConflict(request, order, code) {
    const old = await read(order.id);
    const { status, data } = await request();
    assert.deepEqual([status, data.code], [409, code]);
    assert.deepEqual(await read(order.id), old);
}

test("delivered: the order, the attempt, the payment, one event and its notifications share one time", async () => {
    const driver = await addDriver();
    const order = await addOnTheWay(customer.id, driver, admin.id);
    const { status, data } = await deliver(driver, order.attemptId);
    assert.equal(status, 200);

    const saved = await read(order.id);
    const [attempt] = saved.attempts;
    const [event, ...others] = saved.events;
    assert.deepEqual(others, []);
    assert.deepEqual([saved.status, saved.paymentStatus, attempt.status, attempt.failureReason], ["DELIVERED", "COLLECTED", "DELIVERED", null]);
    for (const time of [saved.deliveredAt, saved.updatedAt, attempt.completedAt, event.createdAt]) assert.equal(time.toISOString(), data.completedAt);
    assert.deepEqual(
        [event.actorId, event.action, event.fromStatus, event.toStatus, event.reason],
        [driver.id, "DELIVERED", "OUT_FOR_DELIVERY", "DELIVERED", null],
    );
    assert.deepEqual(sentTo(event), [admin, admin2, customer].map(({ id }) => `ORDER_DELIVERED ${id}`).sort());
    for (const key of ["subtotal", "deliveryFee", "total"]) assert.equal(String(saved[key]), String(order[key]));
});

test("delivering needs the driver to say all the cash was collected", async () => {
    const driver = await addDriver();
    const order = await addOnTheWay(customer.id, driver, admin.id);
    const old = await read(order.id);
    for (const body of [{}, { cashCollected: false }, { cashCollected: "true" }, { cashCollected: true, amount: 1 }, { cashCollected: true, driverId: driver.id }]) {
        assert.equal((await deliver(driver, order.attemptId, { body })).status, 400, JSON.stringify(body));
    }
    assert.equal((await deliver(driver, order.attemptId, { body: undefined, text: "cashCollected=true" })).status, 415);
    assert.deepEqual(await read(order.id), old);
});

test("failed: the reason is saved, nothing is collected, and the customer never sees the note", async () => {
    const driver = await addDriver();
    const owner = await signUp();
    const order = await addOnTheWay(owner.id, driver, admin.id);
    const { status, data } = await fail(driver, order.attemptId, { body: { reason: "WRONG_ADDRESS", note: "  Private words  " } });
    assert.equal(status, 200);

    const saved = await read(order.id);
    const [attempt] = saved.attempts;
    const [event] = saved.events;
    assert.deepEqual([saved.status, saved.paymentStatus, saved.deliveredAt], ["FAILED_DELIVERY", order.paymentStatus, null]);
    assert.deepEqual([attempt.status, attempt.failureReason, attempt.failureNote, attempt.resolution], ["FAILED", "WRONG_ADDRESS", "Private words", null]);
    assert.equal(attempt.completedAt.toISOString(), data.completedAt);
    assert.deepEqual([event.action, event.toStatus, event.reason], ["DELIVERY_FAILED", "FAILED_DELIVERY", null]);
    assert.deepEqual(sentTo(event), [admin, admin2, owner].map(({ id }) => `DELIVERY_FAILED ${id}`).sort());

    const feed = await notifications("GET", "", { headers: owner.cookie });
    assert.deepEqual(feed.data.notifications.map(({ type }) => type), ["DELIVERY_FAILED"]);
    assert.equal(JSON.stringify(feed.data).includes("Private words"), false);
    const details = await adminOrderDetails(order.id, { headers: admin.cookie });
    assert.equal(details.data.data.deliveryAttempts[0].failureNote, "Private words");
});

test("a failure needs a known reason, and another reason needs words", async () => {
    const driver = await addDriver();
    const order = await addOnTheWay(customer.id, driver, admin.id);
    const old = await read(order.id);
    for (const body of [{}, { reason: "LATE" }, { reason: "OTHER" }, { reason: "OTHER", note: "   " }, { reason: "NO_ANSWER", note: "x".repeat(501) }, { reason: "NO_ANSWER", status: "DELIVERED" }]) {
        assert.equal((await fail(driver, order.attemptId, { body })).status, 400, JSON.stringify(body).slice(0, 60));
    }
    assert.deepEqual(await read(order.id), old);
    assert.equal((await fail(driver, order.attemptId, { body: { reason: "OTHER", note: "x".repeat(500) } })).status, 200);
});

test("with the setting off only the customer is told", async () => {
    await prisma.restaurantSettings.updateMany({ data: { notifyDeliveryOutcome: false } });
    for (const [send, type] of [[deliver, "ORDER_DELIVERED"], [fail, "DELIVERY_FAILED"]]) {
        const driver = await addDriver();
        const order = await addOnTheWay(customer.id, driver, admin.id);
        assert.equal((await send(driver, order.attemptId)).status, 200);
        assert.deepEqual(sentTo((await read(order.id)).events[0]), [`${type} ${customer.id}`]);
    }
});

test("an admin who is the customer gets one notification", async () => {
    const driver = await addDriver();
    const order = await addOnTheWay(admin.id, driver, admin2.id);
    assert.equal((await deliver(driver, order.attemptId)).status, 200);
    assert.deepEqual(sentTo((await read(order.id)).events[0]), [admin, admin2].map(({ id }) => `ORDER_DELIVERED ${id}`).sort());
});

test("another driver's order and a missing one get the same 404, and nothing changes", async () => {
    const [driver, other] = [await addDriver(), await addDriver()];
    const order = await addOnTheWay(customer.id, driver, admin.id);
    const old = await read(order.id);
    for (const send of [deliver, fail]) {
        const missing = await send(other, "missing");
        assert.equal(missing.status, 404);
        for (const id of [order.attemptId, order.id]) {
            const result = await send(other, id);
            assert.deepEqual([result.status, result.data], [404, missing.data]);
        }
    }
    assert.deepEqual(await read(order.id), old);
});

test("a second answer never changes the first one", async () => {
    for (const first of [deliver, fail]) {
        const driver = await addDriver();
        const order = await addOnTheWay(customer.id, driver, admin.id);
        assert.equal((await first(driver, order.attemptId)).status, 200);
        for (const again of [deliver, fail]) await assertConflict(() => again(driver, order.attemptId), order, "DELIVERY_ALREADY_RECORDED");
    }
});

test("a replaced driver can't end the order, not even after it comes back to them as a new attempt", async () => {
    const [first, second] = [await addDriver(), await addDriver()];
    const order = await addOnTheWay(customer.id, first, admin.id);
    assert.equal((await replace(order, second)).status, 200);
    for (const send of [deliver, fail]) await assertConflict(() => send(first, order.attemptId), order, "DELIVERY_ATTEMPT_CHANGED");

    const [{ attemptId }] = (await get("orders", second)).data.orders;
    assert.equal((await replace({ ...order, attemptId }, first)).status, 200);
    for (const send of [deliver, fail]) await assertConflict(() => send(first, order.attemptId), order, "DELIVERY_ATTEMPT_CHANGED");
    const [current] = (await get("orders", first)).data.orders;
    assert.equal((await deliver(first, current.attemptId)).status, 200);
});

test("two answers at once: only one is saved", async () => {
    for (const [one, two] of [[deliver, deliver], [deliver, fail], [fail, fail]]) {
        for (let turn = 0; turn < rounds; turn++) {
            const driver = await addDriver();
            const order = await addOnTheWay(customer.id, driver, admin.id);
            const results = await Promise.all([one(driver, order.attemptId), two(driver, order.attemptId, { headers: driver.bearer })]);
            assert.deepEqual(results.map(({ status, data }) => data.code ?? status).map(String).sort(), ["200", "DELIVERY_ALREADY_RECORDED"]);
            assert.equal((await read(order.id)).events.length, 1);
        }
    }
});

test("an answer and a replacement at once: the order goes to one of them only", async () => {
    for (const send of [deliver, fail]) {
        for (let turn = 0; turn < rounds; turn++) {
            const [driver, next] = [await addDriver(), await addDriver()];
            const order = await addOnTheWay(customer.id, driver, admin.id);
            const requests = [() => send(driver, order.attemptId), () => replace(order, next)];
            const results = await Promise.all((turn % 2 ? requests.toReversed() : requests).map((request) => request()));
            const [answer, moved] = turn % 2 ? results.toReversed() : results;
            const { status, attempts } = await read(order.id);
            if (answer.status === 200) {
                assert.equal(moved.status, 409);
                assert.equal(attempts.length, 1);
                assert.notEqual(status, "OUT_FOR_DELIVERY");
            } else {
                assert.deepEqual([moved.status, answer.status, answer.data.code], [200, 409, "DELIVERY_ATTEMPT_CHANGED"]);
                assert.deepEqual([status, ...attempts.map((attempt) => attempt.status)], ["OUT_FOR_DELIVERY", "CANCELLED", "ASSIGNED"]);
            }
        }
    }
});

test("when the notifications can't be saved, nothing else is", async () => {
    await prisma.$executeRawUnsafe(`CREATE FUNCTION "refuse"() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'refused'; END $$`);
    await prisma.$executeRawUnsafe(`CREATE TRIGGER "refuse" BEFORE INSERT ON "Notification" FOR EACH ROW EXECUTE FUNCTION "refuse"()`);
    try {
        for (const send of [deliver, fail]) {
            const driver = await addDriver();
            const order = await addOnTheWay(customer.id, driver, admin.id);
            const old = await read(order.id);
            assert.equal((await send(driver, order.attemptId)).status, 500);
            assert.deepEqual(await read(order.id), old);
        }
    } finally {
        await prisma.$executeRawUnsafe(`DROP TRIGGER "refuse" ON "Notification"`);
        await prisma.$executeRawUnsafe(`DROP FUNCTION "refuse"()`);
    }
});

test("a failed delivery can go out again, and the driver is free for a new order", async () => {
    const driver = await addDriver();
    const order = await addOnTheWay(customer.id, driver, admin.id);
    assert.equal((await fail(driver, order.attemptId)).status, 200);
    assert.equal((await get("me", driver)).data.availability, "AVAILABLE");
    assert.equal((await orderAction("reassign", order.id, { headers: admin.cookie, body: { driverId: driver.id, expectedAttemptId: order.attemptId } })).status, 200);
    const [again] = (await get("orders", driver)).data.orders;
    assert.notEqual(again.attemptId, order.attemptId);
    assert.equal((await deliver(driver, again.attemptId)).status, 200);
    assert.deepEqual((await read(order.id)).attempts.map(({ status, resolution }) => [status, resolution]), [["FAILED", "REASSIGNED"], ["DELIVERED", null]]);
});

test("closing a failure tells the customer it was reviewed, without the restaurant's or the driver's words", async () => {
    const [driver, owner] = [await addDriver(), await signUp()];
    const order = await addOnTheWay(owner.id, driver, admin.id);
    await fail(driver, order.attemptId, { body: { reason: "OTHER", note: "Driver words" } });
    assert.equal((await orderAction("close-failure", order.id, { headers: admin.cookie, body: { reason: "Internal words" } })).status, 200);

    const { status, attempts, events } = await read(order.id);
    assert.deepEqual([status, attempts[0].resolution, attempts[0].failureNote], ["FAILED_DELIVERY", "CLOSED", "Driver words"]);
    assert.deepEqual(sentTo(events.at(-1)), [`DELIVERY_REVIEW_CLOSED ${owner.id}`]);
    const { data } = await notifications("GET", "", { headers: owner.cookie });
    assert.deepEqual(data.notifications.map(({ type }) => type), ["DELIVERY_REVIEW_CLOSED", "DELIVERY_FAILED"]);
    for (const words of ["Driver words", "Internal words"]) assert.equal(JSON.stringify(data).includes(words), false);
});

test("only a delivered order counts as a sale, without its delivery fee", async () => {
    const sales = async () => Number((await adminReport("", { headers: admin.cookie })).data.data.sales?.month ?? 0);
    const old = await sales();
    for (const [send, sold] of [[fail, 0], [deliver, 7654321]]) {
        const driver = await addDriver();
        const { attemptId } = await addOnTheWay(customer.id, driver, admin.id, { subtotal: 7654321, deliveryFee: 20, total: 7654341 });
        assert.equal((await send(driver, attemptId)).status, 200);
        assert.equal((await sales()) - old, sold);
    }
    const wrong = { status: "FAILED_DELIVERY", OR: [{ paymentStatus: "COLLECTED" }, { deliveredAt: { not: null } }] };
    assert.equal(await prisma.order.count({ where: wrong }), 0);
});

test("an order without an attempt in hand can't be ended", async () => {
    const driver = await addDriver();
    for (const status of ["PENDING", "IN_PROGRESS", "CANCELLED"]) {
        const order = await addOrder(customer.id, { status });
        for (const send of [deliver, fail]) assert.equal((await send(driver, order.id)).status, 404);
        assert.equal((await read(order.id)).status, status);
    }
});
