// The drivers list and statistics, creating a driver, and one driver's details and delivery history
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { listCustomers } from "./admin-customers.helpers.mjs";
import { addOrder, authApi, driverOptions, prisma, send, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const api = "app/api/admin/drivers";
const listRoute = await load(`${api}/route.ts`);
const driverRoute = await load(`${api}/[driverId]/route.ts`);
const historyRoute = await load(`${api}/[driverId]/history/route.ts`);

const at = (day, hour = 10) => new Date(Date.UTC(2026, 5, day, hour));

let admin, customer;
const drivers = {};

async function addDriver(data, { isAvailable = true, createdAt, role = "driver" } = {}) {
    const user = await signUp({ role, ...data });
    const { number } = await prisma.driverProfile.create({ data: { userId: user.id, isAvailable, createdAt } });
    return { ...user, number };
}

// Each attempt on an order of its own, unless one is given
async function addAttempt(driverId, data, orderId, orderStatus = "OUT_FOR_DELIVERY") {
    orderId ??= (await addOrder(customer.id, { status: orderStatus })).id;
    const attemptNumber = 1 + (await prisma.deliveryAttempt.count({ where: { orderId } }));
    return prisma.deliveryAttempt.create({ data: { orderId, driverId, attemptNumber, assignedById: admin.id, ...data } });
}

before(async () => {
    admin = await signUp({ role: "admin" });
    customer = await signUp();

    const add = async (key, day, data, options) => {
        drivers[key] = await addDriver(
            { name: key, email: `${key}@fleet.test`, phoneNumber: `0100000000${day}`, ...data },
            { createdAt: at(day), ...options },
        );
    };
    await add("ahmed", 1, { name: "أحمد علي", username: "ahmed.ali", displayUsername: "ahmed.ali", phoneNumber: "01255566677" });
    await add("busy", 2);
    await add("off", 3, {}, { isAvailable: false });
    await add("suspended", 4, { banned: true, banReason: "Late" });
    await add("ended", 5, { banned: true, banExpires: new Date(Date.now() - 1000) });
    await add("archived", 6, { archivedAt: at(20), banned: true });
    await add("wildcard", 7, { name: "100%_sure\\ rider" });
    await addAttempt(drivers.busy.id, {});

    // None of these is a driver: another role with a profile, and the role without one
    await addDriver({ name: "Admin With Profile", email: "admin-profile@fleet.test" }, { role: "admin" });
    await addDriver({ name: "Customer With Profile", email: "user-profile@fleet.test" }, { role: "user" });
    await signUp({ role: "driver", name: "No Profile", email: "no-profile@fleet.test" });
});
after(() => stop(prisma));

const get = async (route, path, params, headers = admin.cookie) => {
    const result = await send(route, "GET", `/admin/drivers${path}`, { headers, params });
    assert.equal(result.headers.get("cache-control"), "private, no-store");
    return result;
};
const list = async (query = {}) => {
    const { status, data } = await get(listRoute, `?${new URLSearchParams(query)}`);
    assert.equal(status, 200, JSON.stringify(data));
    return data;
};
const names = async (query) => (await list(query)).data.map(({ name }) => name);
const keys = (...list) => list.map((key) => (key === "ahmed" ? "أحمد علي" : key === "wildcard" ? "100%_sure\\ rider" : key));
const details = (id) => get(driverRoute, `/${id}`, { driverId: id });
const history = (id, query = "") => get(historyRoute, `/${id}/history${query}`, { driverId: id });

// --- List and statistics ---

test("only accounts with the driver role and a profile are listed, newest first, without archived ones", async () => {
    assert.deepEqual(await names(), keys("wildcard", "ended", "suspended", "off", "busy", "ahmed"));
});

test("a row shows the account, the switch and the counts, and nothing private", async () => {
    const [row] = (await list({ search: "busy" })).data;
    assert.deepEqual(row, {
        id: drivers.busy.id, number: drivers.busy.number, name: "busy", username: null, email: "busy@fleet.test",
        phoneNumber: "01000000002", accountStatus: "ACTIVE", availability: "BUSY", activeCount: 1, deliveredCount: 0,
        failedCount: 0, createdAt: at(2).toISOString(),
    });
    const availability = Object.fromEntries((await list()).data.map((driver) => [driver.id, driver.availability]));
    assert.deepEqual(
        ["ahmed", "busy", "off", "suspended", "ended"].map((key) => availability[drivers[key].id]),
        ["AVAILABLE", "BUSY", "UNAVAILABLE", "UNAVAILABLE", "AVAILABLE"],
    );
});

test("each account status has its own list", async () => {
    assert.deepEqual(await names({ status: "ACTIVE" }), keys("wildcard", "ended", "off", "busy", "ahmed"));
    assert.deepEqual(await names({ status: "SUSPENDED" }), keys("suspended"));
    assert.deepEqual(await names({ status: "ARCHIVED" }), keys("archived"));
});

test("search finds by name, username, email, phone and driver code, with no wildcards", async () => {
    const { number } = drivers.ahmed;
    for (const search of ["أحمد", "AHMED.ALI", "ahmed@fleet", "5556667", `DRV-00${number}`, `#${number}`]) {
        assert.deepEqual(await names({ search }), keys("ahmed"), search);
    }
    for (const search of ["%", "_", "\\"]) assert.deepEqual(await names({ search }), keys("wildcard"), search);
    for (const search of ["Admin With Profile", "Customer With Profile", "No Profile"]) assert.deepEqual(await names({ search }), [], search);
    assert.deepEqual(await names({ search: "archived" }), []);
    assert.deepEqual(await names({ search: "archived", status: "ARCHIVED" }), keys("archived"));
});

test("pages come from the server, and the statistics never follow the page, search or filter", async () => {
    const statistics = { totalDrivers: 6, availableDrivers: 3, suspendedDrivers: 1 };
    const second = await list({ limit: 4, page: 2 });
    assert.deepEqual(second.data.map(({ name }) => name), keys("busy", "ahmed"));
    assert.deepEqual([second.pagination.total, second.pagination.totalPages], [6, 2]);
    for (const query of [{}, { limit: 1, page: 3 }, { search: "nobody" }, { status: "ARCHIVED" }, { status: "SUSPENDED", search: "a" }, { page: 99 }]) {
        assert.deepEqual((await list(query)).statistics, statistics, JSON.stringify(query));
    }
    assert.deepEqual((await list({ search: "nobody" })).data, []);
});

test("bad queries are refused, and only an admin gets in", async () => {
    for (const query of ["?page=0", "?page=x", "?limit=0", "?limit=1000", "?status=DELETED"]) {
        assert.equal((await get(listRoute, query)).status, 400, query);
    }
    const driver = drivers.ahmed;
    for (const [headers, status] of [[{}, 401], [customer.cookie, 403], [driver.bearer, 403]]) {
        assert.equal((await get(listRoute, "", undefined, headers)).status, status);
        assert.equal((await get(driverRoute, `/${driver.id}`, { driverId: driver.id }, headers)).status, status);
        assert.equal((await get(historyRoute, `/${driver.id}/history`, { driverId: driver.id }, headers)).status, status);
    }
});

// --- Details and delivery history ---

test("performance counts each driver's own attempts, whatever happened to the order later", async () => {
    const [first, second] = [await addDriver({ name: "First Try" }), await addDriver({ name: "Second Try" })];
    const { id: orderId } = await addOrder(customer.id, { status: "DELIVERED" });
    await addAttempt(first.id, { status: "FAILED", failureReason: "NO_ANSWER", resolution: "REASSIGNED" }, orderId);
    await addAttempt(second.id, { status: "DELIVERED" }, orderId);
    await addAttempt(first.id, { status: "CANCELLED" }, undefined, "DELIVERED");
    const active = await addAttempt(first.id, {}, undefined, "OUT_FOR_DELIVERY");

    const counts = async (id) => {
        const { data } = (await details(id)).data;
        return [data.activeCount, data.deliveredCount, data.failedCount, data.withdrawnCount];
    };
    assert.deepEqual(await counts(first.id), [1, 0, 1, 1]);
    assert.deepEqual(await counts(second.id), [0, 1, 0, 0]);
    assert.deepEqual((await details(first.id)).data.data.activeAssignments.map(({ attemptId }) => attemptId), [active.id]);

    // The second driver delivered the order, the first one's history still says they failed it
    const rows = (await history(first.id)).data.data;
    assert.ok(rows.some((row) => row.orderId === orderId && row.attemptStatus === "FAILED" && row.resolution === "REASSIGNED"));
    assert.deepEqual((await history(second.id)).data.data.map(({ attemptStatus }) => attemptStatus), ["DELIVERED"]);
});

test("history is paged, newest first, with a fixed order for the same moment", async () => {
    const driver = await addDriver({ name: "Long History" });
    const made = [];
    for (const day of [1, 2, 3, 3, 3, 4, 5]) made.push(await addAttempt(driver.id, { status: "DELIVERED", assignedAt: at(day) }));
    const expected = made
        .toSorted((a, b) => b.assignedAt - a.assignedAt || (a.id < b.id ? 1 : -1))
        .map(({ id }) => id);

    const pages = [];
    for (const page of [1, 2, 3]) pages.push((await history(driver.id, `?page=${page}`)).data);
    assert.deepEqual(pages.map(({ data }) => data.length), [5, 2, 0]);
    assert.deepEqual(pages.flatMap(({ data }) => data.map(({ attemptId }) => attemptId)), expected);
    assert.deepEqual([pages[0].pagination.total, pages[0].pagination.totalPages], [7, 2]);
    assert.deepEqual(Object.keys(pages[0].data[0]).sort(), [
        "assignedAt", "attemptId", "attemptNumber", "attemptStatus", "completedAt", "failureReason", "orderId", "orderNumber", "resolution",
    ]);
    assert.equal((await history(driver.id, "?page=0")).status, 400);
});

test("suspended and archived drivers can still be opened, without credentials in the answer", async () => {
    for (const [key, status] of [["suspended", "SUSPENDED"], ["archived", "ARCHIVED"]]) {
        const { data } = (await details(drivers[key].id)).data;
        assert.deepEqual([data.accountStatus, data.availability], [status, "UNAVAILABLE"]);
        assert.equal((await history(drivers[key].id)).status, 200);
        assert.ok(!/password|token|secret|"accounts"|"sessions"/i.test(JSON.stringify(data)));
    }
});

test("an account that isn't a driver is not found", async () => {
    const others = [customer.id, admin.id, "does-not-exist"];
    for (const email of ["admin-profile@fleet.test", "user-profile@fleet.test", "no-profile@fleet.test"]) {
        others.push((await prisma.user.findUnique({ where: { email } })).id);
    }
    for (const id of others) {
        for (const result of [await details(id), await history(id)]) {
            assert.deepEqual([result.status, result.data], [404, { error: "Driver not found" }], id);
        }
    }
});

// --- Creating a driver ---

const form = { name: "New Rider", username: "New.Rider", email: "New.Rider@Fleet.test", phoneNumber: "01033344455", password: "rider-password-1" };
const create = (changes = {}, headers = admin.cookie) =>
    send(listRoute, "POST", "/admin/drivers", { headers, body: { ...form, ...changes } });
const sizes = async () => [
    await prisma.user.count(), await prisma.account.count(), await prisma.driverProfile.count(), await prisma.session.count(),
];
const refused = async (request, status, code) => {
    const start = await sizes();
    const result = await request();
    assert.equal(result.status, status, JSON.stringify(result.data));
    assert.equal(result.data.code, code);
    assert.deepEqual(await sizes(), start);
};

test("a new driver gets a role, a number, a hashed password and a profile, all at once", async () => {
    const [users, accounts, profiles, sessions] = await sizes();
    const { status, data, headers } = await create();
    assert.equal(status, 201, JSON.stringify(data));
    assert.equal(headers.get("cache-control"), "private, no-store");
    assert.deepEqual(Object.keys(data.data).sort(), ["createdAt", "email", "id", "name", "number", "phoneNumber", "username"]);
    // The admin stays signed in, and no session is made for the driver
    assert.deepEqual(await sizes(), [users + 1, accounts + 1, profiles + 1, sessions]);

    const saved = await prisma.user.findUnique({ where: { id: data.data.id }, include: { accounts: true, driverProfile: true } });
    assert.deepEqual([saved.role, saved.username, saved.email], ["driver", "new.rider", "new.rider@fleet.test"]);
    assert.equal(saved.driverProfile.number, data.data.number);
    assert.equal(saved.accounts[0].providerId, "credential");
    assert.notEqual(saved.accounts[0].password, form.password);
});

test("the new driver can sign in, is no customer, and can take an order", async () => {
    const { id } = await prisma.user.findUnique({ where: { email: "new.rider@fleet.test" } });
    for (const [path, body] of [
        ["/sign-in/username", { username: form.username, password: form.password }],
        ["/sign-in/email", { email: form.email, password: form.password }],
    ]) {
        assert.equal((await authApi("POST", path, { body })).status, 200, path);
    }
    const customers = await listCustomers("?search=New+Rider", { headers: admin.cookie });
    assert.deepEqual(customers.data.data, []);

    const order = await addOrder(customer.id, { status: "IN_PROGRESS" });
    const options = await driverOptions(order.id, "?search=New+Rider", { headers: admin.cookie });
    assert.deepEqual(options.data.data.map((driver) => [driver.id, driver.canAssign]), [[id, true]]);
});

test("a role, a status, an id or a number sent with the form is refused", async () => {
    const extra = [
        { role: "admin" }, { role: "driver" }, { banned: true }, { banReason: "x" }, { banExpires: null }, { archivedAt: null },
        { emailVerified: true }, { id: "chosen" }, { number: 1 }, { confirmPassword: form.password },
    ];
    for (const fields of extra) {
        await refused(() => create({ username: "extra_rider", email: "extra@fleet.test", ...fields }), 400);
    }
    for (const fields of [
        { password: "short" }, { password: "a".repeat(129) }, { username: "ab" }, { username: "with space" },
        { email: "not-an-email" }, { phoneNumber: "12345" }, { name: "ab" },
    ]) {
        await refused(() => create({ username: "extra_rider", email: "extra@fleet.test", ...fields }), 400);
    }
});

test("a taken email or username is refused, whatever its case", async () => {
    await refused(() => create({ username: "another_rider", email: "NEW.RIDER@fleet.test" }), 409, "EMAIL_TAKEN");
    await refused(() => create({ username: "NEW.RIDER", email: "another@fleet.test" }), 409, "USERNAME_TAKEN");
});

test("sending the same form twice at once makes one account", async () => {
    const [users, , profiles] = await sizes();
    const twin = { username: "twin_rider", email: "twin@fleet.test" };
    const results = await Promise.all([create(twin), create(twin)]);
    assert.deepEqual(results.map(({ status }) => status).sort(), [201, 409]);
    const [usersNow, , profilesNow] = await sizes();
    assert.deepEqual([usersNow, profilesNow], [users + 1, profiles + 1]);
});

test("only an admin can make a driver, and never from another site", async () => {
    const other = { username: "sneaky_rider", email: "sneaky@fleet.test" };
    await refused(() => create(other, {}), 401);
    await refused(() => create(other, customer.cookie), 403);
    await refused(() => create(other, { cookie: admin.cookie.cookie }), 403);
    await refused(() => create(other, { ...admin.cookie, origin: "https://evil.example" }), 403);
});

test("if the profile can't be saved, neither is the account", async (t) => {
    t.mock.method(console, "error", () => {});
    await prisma.$executeRaw`ALTER TABLE "DriverProfile" ADD CONSTRAINT "no_new_profile" CHECK (false) NOT VALID`;
    await refused(() => create({ username: "half_rider", email: "half@fleet.test" }), 500);
    await prisma.$executeRaw`ALTER TABLE "DriverProfile" DROP CONSTRAINT "no_new_profile"`;
    assert.equal(await prisma.user.count({ where: { email: "half@fleet.test" } }), 0);
});
