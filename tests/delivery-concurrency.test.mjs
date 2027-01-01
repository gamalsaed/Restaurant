// Requests that arrive together. PGlite gives the app one connection, so there the database takes them one
// after the other. Only a run against a real Postgres tests the row locks: see PROJECT_STATUS.md
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { addOrder, authApi, orderAction, prisma, send, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const api = "app/api/admin/drivers/[driverId]";
const driverRoute = await load(`${api}/route.ts`);
const suspendRoute = await load(`${api}/suspend/route.ts`);
const archiveRoute = await load(`${api}/archive/route.ts`);
const availabilityRoute = await load(`${api}/availability/route.ts`);

const rounds = 6;
let admin, admin2, customer;
before(async () => {
    admin = await signUp({ role: "admin" });
    admin2 = await signUp({ role: "admin" });
    customer = await signUp();
});
after(() => stop(prisma));

async function addDriver() {
    const user = await signUp({ role: "driver" });
    await prisma.driverProfile.create({ data: { userId: user.id } });
    return user;
}
const addReady = () => addOrder(customer.id, { status: "IN_PROGRESS" });
async function addOnTheWay(driver) {
    const order = await addOrder(customer.id, {
        status: "OUT_FOR_DELIVERY",
        attempts: { create: { attemptNumber: 1, driverId: driver.id, assignedById: admin.id } },
    });
    const { id } = await prisma.deliveryAttempt.findFirst({ where: { orderId: order.id } });
    return { ...order, attemptId: id };
}

const assign = (order, driver, who = admin) =>
    orderAction("assign", order.id, { headers: who.cookie, body: { driverId: driver.id } });
const replace = (order, driver, who = admin) =>
    orderAction("replace-driver", order.id, { headers: who.cookie, body: { driverId: driver.id, expectedAttemptId: order.attemptId } });

const call = (route, method, driver, path, body, who = admin) =>
    send(route, method, `/admin/drivers/${driver.id}${path}`, { headers: who.cookie, body, params: { driverId: driver.id } });
// What an admin has on screen when they press a button
async function view(driver) {
    const { version, accountStatus, suspension, availabilityVersion } = (await call(driverRoute, "GET", driver, "")).data.data;
    return { expected: { version, status: accountStatus, isSuspended: suspension !== null }, version, availabilityVersion };
}
const suspend = (driver, { expected }, who) => call(suspendRoute, "POST", driver, "/suspend", { reason: "Late", expected }, who);
const archive = (driver, { expected }, who) => call(archiveRoute, "POST", driver, "/archive", { expected }, who);
const edit = (driver, name, { version }, who) => call(driverRoute, "PATCH", driver, "", { name, expected: { version } }, who);
const switchOff = (driver, { availabilityVersion }, who) =>
    call(availabilityRoute, "PATCH", driver, "/availability", { isAvailable: false, expected: { availabilityVersion } }, who);

// Sends both together, taking turns at which one goes first. The answers come back in the order given
async function together(turn, first, second) {
    const results = await Promise.all(turn % 2 ? [second(), first()] : [first(), second()]);
    if (turn % 2) results.reverse();
    return results.map(({ status, data }) => (status === 200 ? 200 : (data?.code ?? status)));
}

// Everything a request could have written for one order
async function written(order) {
    const { status } = await prisma.order.findUnique({ where: { id: order.id } });
    const attempts = await prisma.deliveryAttempt.findMany({ where: { orderId: order.id }, orderBy: { attemptNumber: "asc" } });
    return {
        status,
        attempts: attempts.map((attempt) => attempt.status),
        drivers: attempts.map((attempt) => attempt.driverId),
        events: await prisma.orderEvent.count({ where: { orderId: order.id } }),
        notifications: await prisma.notification.count({ where: { event: { orderId: order.id } } }),
    };
}
const untouched = { status: "IN_PROGRESS", attempts: [], drivers: [], events: 0, notifications: 0 };
// Assigned and still in the kitchen, nobody has been told yet
const waitingWith = (driver) => ({ status: "IN_PROGRESS", attempts: ["ASSIGNED"], drivers: [driver.id], events: 1, notifications: 0 });
const stillWith = (driver) => ({ status: "OUT_FOR_DELIVERY", attempts: ["ASSIGNED"], drivers: [driver.id], events: 0, notifications: 0 });
const replaced = (from, to) => ({
    status: "OUT_FOR_DELIVERY", attempts: ["CANCELLED", "ASSIGNED"], drivers: [from.id, to.id], events: 1, notifications: 3,
});
const account = (driver) => prisma.user.findUnique({ where: { id: driver.id } });
const activeDeliveries = (driver) => prisma.deliveryAttempt.count({ where: { driverId: driver.id, status: "ASSIGNED" } });

test("two admins give one driver two orders: both wait in the same trip", async () => {
    for (let turn = 0; turn < rounds; turn++) {
        const driver = await addDriver();
        const [one, two] = [await addReady(), await addReady()];
        const results = await together(turn, () => assign(one, driver), () => assign(two, driver, admin2));
        assert.deepEqual(results, [200, 200]);
        for (const order of [one, two]) assert.deepEqual(await written(order), waitingWith(driver));
        const trips = await prisma.deliveryTrip.findMany({ where: { driverId: driver.id }, include: { attempts: true } });
        assert.deepEqual(trips.map((trip) => [trip.status, trip.attempts.length]), [["PREPARING", 2]]);
        assert.equal(await activeDeliveries(driver), 2);
    }
});

test("two admins give one order two drivers: one gets through", async () => {
    for (let turn = 0; turn < rounds; turn++) {
        const [karim, sami] = [await addDriver(), await addDriver()];
        const order = await addReady();
        const results = await together(turn, () => assign(order, karim), () => assign(order, sami, admin2));
        assert.equal(results.filter((result) => result === 200).length, 1, String(results));
        assert.ok(results.some((result) => ["INVALID_ORDER_TRANSITION", "ORDER_STATE_CONFLICT"].includes(result)), String(results));
        const { attempts, events } = await written(order);
        assert.deepEqual([attempts, events], [["ASSIGNED"], 1]);
    }
});

test("two admins replace the same assignment: one gets through", async () => {
    for (let turn = 0; turn < rounds; turn++) {
        const [from, karim, sami] = [await addDriver(), await addDriver(), await addDriver()];
        const order = await addOnTheWay(from);
        const results = await together(turn, () => replace(order, karim), () => replace(order, sami, admin2));
        assert.deepEqual(results.map(String).sort(), ["200", "DELIVERY_ATTEMPT_CHANGED"]);
        assert.deepEqual(await written(order), replaced(from, results[0] === 200 ? karim : sami));
    }
});

test("two orders are moved to the same new driver: one gets through", async () => {
    for (let turn = 0; turn < rounds; turn++) {
        const [first, second, to] = [await addDriver(), await addDriver(), await addDriver()];
        const [one, two] = [await addOnTheWay(first), await addOnTheWay(second)];
        const results = await together(turn, () => replace(one, to), () => replace(two, to, admin2));
        assert.deepEqual(results.map(String).sort(), ["200", "DRIVER_BUSY"]);
        assert.deepEqual(await written(results[0] === 200 ? two : one), stillWith(results[0] === 200 ? second : first));
        assert.equal(await activeDeliveries(to), 1);
    }
});

for (const [name, block, isBlocked] of [
    ["suspension", suspend, (user) => user.banned === true],
    ["archive", archive, (user) => user.archivedAt !== null],
]) {
    test(`an assignment and a ${name}: whichever is first, no blocked driver gets a delivery`, async () => {
        for (let turn = 0; turn < rounds; turn++) {
            const driver = await addDriver();
            const order = await addReady();
            const opened = await view(driver);
            const [given, blocked] = await together(turn, () => assign(order, driver), () => block(driver, opened, admin2));
            if (given === 200) {
                assert.equal(blocked, "DRIVER_HAS_ACTIVE_DELIVERY");
                assert.equal(isBlocked(await account(driver)), false);
            } else {
                assert.deepEqual([given, blocked], ["DRIVER_NOT_ELIGIBLE", 200]);
                assert.deepEqual(await written(order), untouched);
                assert.equal(isBlocked(await account(driver)), true);
            }
        }
    });
}

test("an assignment and switching the driver off: an order in hand stays", async () => {
    for (let turn = 0; turn < rounds; turn++) {
        const driver = await addDriver();
        const order = await addReady();
        const opened = await view(driver);
        const [given, off] = await together(turn, () => assign(order, driver), () => switchOff(driver, opened, admin2));
        assert.equal(off, 200);
        assert.ok(given === 200 || given === "DRIVER_UNAVAILABLE", String(given));
        assert.equal(await activeDeliveries(driver), given === 200 ? 1 : 0);
        if (given !== 200) assert.deepEqual(await written(order), untouched);
    }
});

test("a replacement and suspending the driver who is leaving", async () => {
    for (let turn = 0; turn < rounds; turn++) {
        const [from, to] = [await addDriver(), await addDriver()];
        const order = await addOnTheWay(from);
        const opened = await view(from);
        const [moved, stopped] = await together(turn, () => replace(order, to), () => suspend(from, opened, admin2));
        assert.equal(moved, 200);
        assert.ok(stopped === 200 || stopped === "DRIVER_HAS_ACTIVE_DELIVERY", String(stopped));
        assert.equal((await account(from)).banned === true, stopped === 200);
        assert.deepEqual(await written(order), replaced(from, to));
    }
});

test("a replacement and suspending the driver who takes over", async () => {
    for (let turn = 0; turn < rounds; turn++) {
        const [from, to] = [await addDriver(), await addDriver()];
        const order = await addOnTheWay(from);
        const opened = await view(to);
        const [moved, stopped] = await together(turn, () => replace(order, to), () => suspend(to, opened, admin2));
        if (moved === 200) {
            assert.equal(stopped, "DRIVER_HAS_ACTIVE_DELIVERY");
            assert.deepEqual(await written(order), replaced(from, to));
        } else {
            assert.deepEqual([moved, stopped], ["DRIVER_NOT_ELIGIBLE", 200]);
            assert.deepEqual(await written(order), stillWith(from));
        }
    }
});

test("two admins change one driver from the same screen: only one is saved", async () => {
    const pairs = {
        edits: [(driver, opened) => edit(driver, "First Admin", opened), (driver, opened) => edit(driver, "Second Admin", opened, admin2)],
        "suspend and archive": [(driver, opened) => suspend(driver, opened), (driver, opened) => archive(driver, opened, admin2)],
        "edit and suspend": [(driver, opened) => edit(driver, "First Admin", opened), (driver, opened) => suspend(driver, opened, admin2)],
        switches: [(driver, opened) => switchOff(driver, opened), (driver, opened) => switchOff(driver, opened, admin2)],
    };
    for (const [name, [first, second]] of Object.entries(pairs)) {
        for (let turn = 0; turn < rounds; turn++) {
            const driver = await addDriver();
            const opened = await view(driver);
            const results = await together(turn, () => first(driver, opened), () => second(driver, opened));
            assert.deepEqual(results.map(String).sort(), ["200", "DRIVER_CHANGED"], name);
        }
    }
});

test("Better Auth's own ban never gets past an assignment", async () => {
    for (const [path, extra] of [["ban-user", {}], ["update-user", { data: { banned: true } }]]) {
        for (let turn = 0; turn < rounds; turn++) {
            const driver = await addDriver();
            const order = await addReady();
            // Only the status counts here, Better Auth words its refusals its own way
            const ban = async () => {
                const { status } = await authApi("POST", `/admin/${path}`, { headers: admin2.cookie, body: { userId: driver.id, ...extra } });
                return { status };
            };
            const [given, banned] = await together(turn, () => assign(order, driver), ban);
            assert.deepEqual([given, banned], [200, 403], path);
            assert.equal((await account(driver)).banned, false);
        }
    }
});
