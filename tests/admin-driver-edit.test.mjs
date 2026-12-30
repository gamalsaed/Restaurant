import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { NextRequest } from "next/server.js";
import { addOrder, adminOrderDetails, adminOrders, deliveryOptions, driverOptions, prisma, send, signUp } from "./helpers.mjs";
import { load, requestHeaders, stop } from "./setup.mjs";

const driverRoute = await load("app/api/admin/drivers/[driverId]/route.ts");
const listRoute = await load("app/api/admin/drivers/route.ts");
const customerOrderRoute = await load("app/api/orders/[orderId]/route.ts");

const saved = { name: "Old Name", phoneNumber: "01011111111" };

let admin, customer;
before(async () => {
    admin = await signUp({ role: "admin" });
    customer = await signUp();
});
after(() => stop(prisma));

async function addDriver(data, hasProfile = true) {
    const user = await signUp({ role: "driver", ...saved, ...data });
    if (hasProfile) await prisma.driverProfile.create({ data: { userId: user.id } });
    return user;
}

const call = (method, id, options) =>
    send(driverRoute, method, `/admin/drivers/${encodeURIComponent(id)}`, { ...options, params: { driverId: id } });
const row = (id) => prisma.user.findUnique({ where: { id } });
// What the admin has in front of them when the dialog opens
const versionOf = async (id) => (await row(id)).updatedAt.toISOString();
const edit = async (id, changes, { version, headers = admin.cookie, ...options } = {}) =>
    call("PATCH", id, { headers, body: { ...changes, expected: { version: version ?? (await versionOf(id)) } }, ...options });

// Everything an edit could touch, by mistake too
const snapshot = async () => {
    const byId = { orderBy: { id: "asc" } };
    return JSON.parse(JSON.stringify(await Promise.all([
        prisma.user.findMany(byId), prisma.driverProfile.findMany({ orderBy: { userId: "asc" } }), prisma.account.findMany(byId),
        prisma.session.findMany(byId), prisma.order.findMany(byId), prisma.deliveryAttempt.findMany(byId),
        prisma.orderEvent.findMany(byId), prisma.notification.findMany(byId),
    ])));
};
const assertPrivate = ({ headers }) => assert.equal(headers.get("cache-control"), "private, no-store");
async function refused(request, status, code) {
    const start = await snapshot();
    const result = await request();
    assert.equal(result.status, status, JSON.stringify(result.data));
    assert.equal(result.data.code, code);
    assertPrivate(result);
    assert.deepEqual(await snapshot(), start);
    return result;
}

test("the name, the phone or both are saved, trimmed, and nothing else changes", async () => {
    const driver = await addDriver();
    let expected = saved;
    for (const [changes, result] of [
        [{ name: "  محمد علي  " }, { name: "محمد علي", phoneNumber: saved.phoneNumber }],
        [{ phoneNumber: " 01222222222 " }, { name: "محمد علي", phoneNumber: "01222222222" }],
        [{ name: "Both Changed", phoneNumber: "01533333333" }, { name: "Both Changed", phoneNumber: "01533333333" }],
    ]) {
        const start = await snapshot();
        const response = await edit(driver.id, changes);
        assert.equal(response.status, 200, JSON.stringify(response.data));
        assertPrivate(response);
        const stored = await row(driver.id);
        assert.deepEqual(response.data, {
            success: true,
            data: { id: driver.id, ...result, version: stored.updatedAt.toISOString(), accountStatus: "ACTIVE", suspension: null },
        });

        const wanted = structuredClone(start);
        const account = wanted[0].find(({ id }) => id === driver.id);
        assert.deepEqual([account.name, account.phoneNumber], [expected.name, expected.phoneNumber]);
        Object.assign(account, { ...result, updatedAt: stored.updatedAt.toISOString() });
        assert.deepEqual(await snapshot(), wanted);
        expected = result;
    }
});

test("the details give the version, and it changes with every save", async () => {
    const driver = await addDriver();
    const read = async () => (await call("GET", driver.id, { headers: admin.cookie })).data.data;
    const first = await read();
    assert.equal(first.version, await versionOf(driver.id));
    const response = await edit(driver.id, { name: "Renamed Driver" }, { version: first.version });
    assert.equal(response.status, 200);
    const next = await read();
    assert.deepEqual([next.name, next.version], ["Renamed Driver", response.data.data.version]);
    assert.notEqual(next.version, first.version);
});

test("a mobile app can edit with a Bearer token", async () => {
    const driver = await addDriver();
    assert.equal((await edit(driver.id, { name: "From Phone" }, { headers: admin.bearer })).status, 200);
});

test("only an active admin from a trusted origin can edit", async () => {
    const driver = await addDriver();
    const change = { name: "Not Allowed" };
    const { cookie, origin } = admin.cookie;
    for (const headers of [{}, { authorization: "Bearer made-up" }, { cookie, origin, authorization: "Bearer made-up" }]) {
        await refused(() => edit(driver.id, change, { headers }), 401);
    }
    for (const data of [{}, { role: "driver" }, { role: "admin", banned: true }, { role: "admin", archivedAt: new Date() }]) {
        const user = await signUp(data);
        for (const headers of [user.cookie, user.bearer, { ...admin.cookie, ...user.bearer }]) {
            await refused(() => edit(driver.id, change, { headers }), 403);
        }
    }
    // The driver can't edit themselves
    for (const headers of [driver.cookie, driver.bearer]) await refused(() => edit(driver.id, change, { headers }), 403);
    for (const headers of [{ cookie }, { cookie, origin: "https://evil.example" }, { cookie, origin: "null" }]) {
        await refused(() => edit(driver.id, change, { headers }), 403);
    }
});

test("bad names, phones, versions and extra fields are refused", async () => {
    const driver = await addDriver();
    const expected = { version: await versionOf(driver.id) };
    const bodies = [
        ...["ab", "   ", "", "Two\nLines", "Nul\0Name", null, 5].map((name) => ({ name, expected })),
        // The phone can be changed but never removed
        ...["0101234567", "010123456789", "01312345678", "+201012345678", "010 1234 5678", "", null].map((phoneNumber) => ({ phoneNumber, expected })),
        {},
        { expected },
        { name: "No Expected" },
        { name: "Empty Expected", expected: {} },
        ...["", "v1", "2026-06-27", null, 5].map((version) => ({ name: "Bad Version", expected: { version } })),
        { name: "Extra Expected", expected: { ...expected, status: "ACTIVE" } },
        ...[
            { email: "new@example.com" }, { username: "other" }, { password: "another-password" }, { role: "admin" }, { number: 1 },
            { banned: true }, { archivedAt: null }, { isAvailable: false }, { id: "another" }, { driverId: "another" },
        ].map((extra) => ({ name: "Sneaky Change", ...extra, expected })),
        [],
    ];
    for (const body of bodies) await refused(() => call("PATCH", driver.id, { headers: admin.cookie, body }), 400);

    const json = JSON.stringify({ name: "As Text", expected });
    const withType = (type, text) => () => call("PATCH", driver.id, { headers: { ...admin.cookie, "content-type": type }, text });
    await refused(withType("application/json", "{not json"), 400);
    await refused(withType("text/plain", json), 415);
    await refused(withType("application/x-www-form-urlencoded", json), 415);
    for (const id of ["a b", "a".repeat(101)]) await refused(() => edit(id, { name: "Bad Id" }, expected), 400);
});

test("only an account with a driver profile and the driver role is found", async () => {
    const version = new Date().toISOString();
    const accounts = [
        await addDriver({ role: "user" }, false),
        await addDriver({ role: "user" }),
        await addDriver({ role: "non_driver" }),
        await addDriver({ role: null }),
        await addDriver({}, false),
        await addDriver({ role: "admin" }, false),
        customer,
        { id: "does-not-exist" },
    ];
    for (const { id } of accounts) {
        const response = await refused(() => edit(id, { name: "Not A Driver" }, { version }), 404);
        assert.deepEqual(response.data, { error: "Driver not found" });
    }
    // A driver who also orders is still a driver
    const both = await addDriver({ role: "user,driver" });
    assert.equal((await edit(both.id, { name: "Both Roles" })).status, 200);
});

test("a suspended driver can be edited and stays suspended", async () => {
    const banExpires = new Date(Date.now() + 86_400_000);
    const driver = await addDriver({ banned: true, banReason: "Late", banExpires });
    const response = await edit(driver.id, { name: "Still Stopped" });
    assert.equal(response.status, 200);
    assert.deepEqual([response.data.data.accountStatus, response.data.data.suspension], ["SUSPENDED", { reason: "Late", until: banExpires.toISOString() }]);
    const stored = await row(driver.id);
    assert.deepEqual([stored.banned, stored.banReason, stored.banExpires], [true, "Late", banExpires]);
});

test("an archived driver can't be edited", async () => {
    for (const data of [{}, { banned: true }]) {
        const driver = await addDriver({ archivedAt: new Date(), ...data });
        await refused(() => edit(driver.id, { name: "Too Late" }), 409, "DRIVER_ARCHIVED");
    }
});

test("a newer change is never replaced by an older form", async () => {
    const driver = await addDriver();
    const version = await versionOf(driver.id);
    assert.equal((await edit(driver.id, { name: "First Admin" }, { version })).status, 200);
    const stale = () => edit(driver.id, { phoneNumber: "01222222222" }, { version });
    const response = await refused(stale, 409, "DRIVER_CHANGED");
    assert.equal(response.data.error, "The driver was changed by someone else");

    // Any change to the account counts, a suspension too
    const opened = await versionOf(driver.id);
    await prisma.user.update({ where: { id: driver.id }, data: { banned: true } });
    await refused(() => edit(driver.id, { name: "Before The Ban" }, { version: opened }), 409, "DRIVER_CHANGED");
});

// The test database takes one transaction at a time, so this can't prove what two at once would do
test("two saves at once from the same form: only one wins", async () => {
    for (let i = 0; i < 4; i++) {
        const driver = await addDriver();
        const version = await versionOf(driver.id);
        const results = await Promise.all(["First", "Second"].map((name) => edit(driver.id, { name: `${name} Admin` }, { version })));
        assert.deepEqual(results.map(({ status, data }) => data.code ?? status).sort(), [200, "DRIVER_CHANGED"]);
    }
});

test("a driver with a delivery can be edited, and everyone sees the new details", async () => {
    const driver = await addDriver();
    const order = await addOrder(customer.id, {
        status: "OUT_FOR_DELIVERY", attempts: { create: { attemptNumber: 1, driverId: driver.id, assignedById: admin.id } },
    });
    const [, ...start] = await snapshot();
    const response = await edit(driver.id, { name: "New Name", phoneNumber: "01222222222" });
    assert.equal(response.status, 200);
    const [, ...end] = await snapshot();
    assert.deepEqual(end, start);

    const headers = admin.cookie;
    const { data: details } = await call("GET", driver.id, { headers });
    assert.deepEqual([details.data.activeCount, details.data.isAvailable, details.data.availability], [1, true, "BUSY"]);

    const { data: { data } } = await adminOrderDetails(order.id, { headers });
    assert.deepEqual([data.driver.name, data.driver.phone, data.deliveryAttempts[0].driver.name], ["New Name", "01222222222", "New Name"]);
    const { data: orders } = await adminOrders(`?driverId=${driver.id}`, { headers });
    assert.equal(orders.data[0].driver.name, "New Name");
    const { data: options } = await driverOptions(order.id, "?search=New%20Name&limit=100", { headers });
    assert.equal(options.data.find(({ id }) => id === driver.id).phone, "01222222222");
    const { data: filter } = await deliveryOptions({ headers });
    assert.equal(filter.data.find(({ id }) => id === driver.id).name, "New Name");
    const { data: list } = await send(listRoute, "GET", "/admin/drivers?search=01222222222", { headers });
    assert.ok(list.data.some(({ id }) => id === driver.id));

    const request = new NextRequest(`http://localhost:3000/api/orders/${order.id}`, { headers: customer.cookie });
    const tracked = await requestHeaders.run(request.headers, () => customerOrderRoute.GET(request, { params: Promise.resolve({ orderId: order.id }) }));
    assert.deepEqual((await tracked.json()).data.driver, { name: "New Name", phone: "01222222222" });
});
