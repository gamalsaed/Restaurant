import assert from "node:assert/strict";
import { after, afterEach, before, test } from "node:test";
import { addOrder, adminOrders, deliveryOptions, prisma, signUp } from "./helpers.mjs";
import { stop } from "./setup.mjs";

let admin, customer;

const list = async () => {
    const { status, data } = await deliveryOptions({ headers: admin.cookie });
    assert.equal(status, 200);
    return data.data;
};
const ids = async () => (await list()).map(({ id }) => id);

async function addDriver(user = {}, profile = {}) {
    const { id } = await signUp({ role: "driver", ...user });
    await prisma.driverProfile.create({ data: { userId: id, ...profile } });
    return id;
}

async function addAttempt(driverId, status) {
    const order = await addOrder(customer.id);
    await prisma.deliveryAttempt.create({
        data: { orderId: order.id, driverId, attemptNumber: 1, status, assignedById: admin.id },
    });
    return order;
}

before(async () => {
    admin = await signUp({ role: "admin" });
    customer = await signUp();
});
afterEach(async () => {
    await prisma.deliveryAttempt.deleteMany();
    await prisma.order.deleteMany();
    await prisma.driverProfile.deleteMany();
});
after(() => stop(prisma));

test("only an active admin gets in", async () => {
    const check = async (headers, status) => {
        const result = await deliveryOptions({ headers });
        assert.equal(result.status, status);
        assert.equal(result.headers.get("cache-control"), "private, no-store");
        assert.deepEqual(Object.keys(result.data), status === 200 ? ["success", "data"] : ["error"]);
    };
    await check({}, 401);
    await check({ authorization: "Bearer made-up" }, 401);

    const accounts = [
        [{}, 403],
        [{ role: "driver" }, 403],
        [{ role: "admin", banned: true }, 403],
        [{ role: "admin", archivedAt: new Date() }, 403],
        [{ role: "admin" }, 200],
    ];
    for (const [data, status] of accounts) {
        const { cookie, bearer } = await signUp(data);
        await check(cookie, status);
        await check(bearer, status);
    }
});

test("no drivers gives an empty list", async () => {
    const { data } = await deliveryOptions({ headers: admin.cookie });
    assert.deepEqual(data, { success: true, data: [] });
});

test("active drivers are all listed by number, with only the public fields", async () => {
    // Saved out of order, so the sorting has something to do
    const unavailable = await addDriver({ name: "Tarek" }, { number: 903, isAvailable: false });
    const busy = await addDriver({ name: "Busy" }, { number: 902 });
    const available = await addDriver({ name: "كريم حسن" }, { number: 901 });
    await addAttempt(busy, "ASSIGNED");

    assert.deepEqual(await list(), [
        { id: available, number: 901, name: "كريم حسن" },
        { id: busy, number: 902, name: "Busy" },
        { id: unavailable, number: 903, name: "Tarek" },
    ]);
});

test("a driver with several deliveries is listed once", async () => {
    const driver = await addDriver();
    for (const status of ["DELIVERED", "FAILED", "ASSIGNED"]) await addAttempt(driver, status);
    assert.deepEqual(await ids(), [driver]);
});

for (const [name, user] of Object.entries({
    archived: { archivedAt: new Date() },
    banned: { banned: true },
    "temporarily banned": { banned: true, banExpires: new Date(Date.now() + 3_600_000) },
    former: { role: "user" },
})) {
    test(`a driver who is ${name} is listed only with old deliveries`, async () => {
        const driver = await addDriver(user);
        assert.deepEqual(await ids(), []);
        await addAttempt(driver, "DELIVERED");
        assert.deepEqual(await ids(), [driver]);
    });
}

test("only an exact driver role counts, alone or in a list", async () => {
    const roles = {
        driver: true,
        "user,driver": true,
        "driver,user": true,
        "user,driver,admin": true,
        non_driver: false,
        driver_assistant: false,
        "user,non_driver": false,
        "driver_assistant,user": false,
        "user,driver_assistant,admin": false,
        user: false,
    };
    const expected = [];
    const others = [];
    for (const [role, listed] of [...Object.entries(roles), [null, false]]) {
        (listed ? expected : others).push(await addDriver({ role, name: `Role ${role}` }));
    }
    assert.deepEqual(await ids(), expected);

    // Old deliveries still bring back the others
    for (const id of others) await addAttempt(id, "DELIVERED");
    assert.deepEqual(await ids(), [...expected, ...others]);
});

test("a driver whose ban ended or was never set is active", async () => {
    const ended = await addDriver({ banned: true, banExpires: new Date(Date.now() - 1000) });
    const neverSet = await addDriver({ banned: null });
    assert.deepEqual(await ids(), [ended, neverSet]);
});

test("every id works as the driverId of the orders list", async () => {
    const orders = new Map();
    for (const user of [{}, { archivedAt: new Date() }]) {
        const driver = await addDriver(user);
        orders.set(driver, (await addAttempt(driver, "DELIVERED")).id);
    }
    orders.set(await addDriver(), undefined);

    const options = await list();
    assert.equal(options.length, 3);
    for (const option of options) {
        const { status, data } = await adminOrders(`?driverId=${option.id}`, { headers: admin.cookie });
        const expected = orders.get(option.id);
        assert.equal(status, 200);
        assert.deepEqual(data.data.map(({ id }) => id), expected ? [expected] : []);
        for (const { driver } of data.data) assert.deepEqual(driver, option);
    }
});

test("a database failure gives a plain 500", async (t) => {
    t.mock.method(console, "error", () => {});
    await prisma.$executeRaw`ALTER TABLE "DriverProfile" RENAME TO "Broken"`;
    const { status, data, headers } = await deliveryOptions({ headers: admin.cookie });
    await prisma.$executeRaw`ALTER TABLE "Broken" RENAME TO "DriverProfile"`;
    assert.deepEqual([status, data], [500, { error: "Something went wrong" }]);
    assert.equal(headers.get("cache-control"), "private, no-store");
});
