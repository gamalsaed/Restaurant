// Suspending, archiving and restoring drivers, their availability switch, and Better Auth's own endpoints
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { addOrder, authApi, driverOptions, orderAction, password, prisma, readSession, run, send, signIn, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const api = "app/api/admin/drivers";
const listRoute = await load(`${api}/route.ts`);
const driverRoute = await load(`${api}/[driverId]/route.ts`);
const historyRoute = await load(`${api}/[driverId]/history/route.ts`);
const availabilityRoute = await load(`${api}/[driverId]/availability/route.ts`);
const actionRoutes = {
    suspend: await load(`${api}/[driverId]/suspend/route.ts`),
    reactivate: await load(`${api}/[driverId]/reactivate/route.ts`),
    archive: await load(`${api}/[driverId]/archive/route.ts`),
    restore: await load(`${api}/[driverId]/restore/route.ts`),
};
const actions = Object.keys(actionRoutes);
const { requireUser } = await load("lib/api-auth.ts");

let admin, customer;
before(async () => {
    admin = await signUp({ role: "admin" });
    customer = await signUp();
});
after(() => stop(prisma));

const hour = 3_600_000;
const past = () => new Date(Date.now() - hour);
const suspendedData = { banned: true, banReason: "Late" };

let count = 0;
async function addDriver(data, hasProfile = true) {
    const username = `lifecycle_${++count}`;
    const user = await signUp({ role: "driver", username, displayUsername: username, ...data });
    if (hasProfile) await prisma.driverProfile.create({ data: { userId: user.id } });
    return { ...user, username };
}

const call = (route, method, id, path, options) =>
    send(route, method, `/admin/drivers/${encodeURIComponent(id)}${path}`, { ...options, params: { driverId: id } });
const row = (id) => prisma.user.findUnique({ where: { id } });
const profile = (id) => prisma.driverProfile.findUnique({ where: { userId: id } });
const sessions = (userId) => prisma.session.count({ where: { userId } });
const details = async (id) => (await call(driverRoute, "GET", id, "", { headers: admin.cookie })).data.data;

// What the admin has in front of them when a dialog opens
async function review(id) {
    const { version, accountStatus, suspension } = await details(id);
    return { version, status: accountStatus, isSuspended: suspension !== null };
}
const actionBody = (action, expected) => ({ expected, ...(action === "suspend" && { reason: "Breaking the rules" }) });
const act = (action, id, { headers = admin.cookie, ...options }) =>
    call(actionRoutes[action], "POST", id, `/${action}`, { headers, ...options });
// Reviews the account and confirms right away
const change = async (action, id, headers) => act(action, id, { headers, body: actionBody(action, await review(id)) });
const done = async (action, id) => {
    const result = await change(action, id);
    assert.equal(result.status, 200, `${action}: ${JSON.stringify(result.data)}`);
    return result;
};

const switchVersion = async (id) => (await profile(id)).updatedAt.toISOString();
const setSwitch = async (id, isAvailable, { version, headers = admin.cookie, ...options } = {}) =>
    call(availabilityRoute, "PATCH", id, "/availability", {
        headers,
        body: { isAvailable, expected: { availabilityVersion: version ?? (await switchVersion(id)) } },
        ...options,
    });

// Everything these operations could touch, by mistake too
const snapshot = async () => {
    const byId = { orderBy: { id: "asc" } };
    return JSON.parse(JSON.stringify(await Promise.all([
        prisma.user.findMany(byId), prisma.driverProfile.findMany({ orderBy: { userId: "asc" } }), prisma.account.findMany(byId),
        prisma.session.findMany(byId), prisma.order.findMany(byId), prisma.deliveryAttempt.findMany(byId),
        prisma.orderEvent.findMany(byId), prisma.notification.findMany(byId),
    ])));
};
// The orders, their attempts, events and notifications
const deliveries = async () => (await snapshot()).slice(4);
const assertPrivate = ({ headers }) => assert.equal(headers.get("cache-control"), "private, no-store");
async function refused(request, status, code) {
    const start = await snapshot();
    const result = await request();
    assert.equal(result.status, status, JSON.stringify(result.data));
    assert.equal(result.data?.code, code);
    assert.deepEqual(await snapshot(), start);
    return result;
}

const addOnTheWay = (driverId) =>
    addOrder(customer.id, {
        status: "OUT_FOR_DELIVERY",
        attempts: { create: { attemptNumber: 1, driverId, assignedById: admin.id } },
    });
const addReady = () => addOrder(customer.id, { status: "IN_PROGRESS" });
const assign = (orderId, driverId) => orderAction("assign", orderId, { headers: admin.cookie, body: { driverId } });
const replace = async (orderId, driverId) => {
    const attempt = await prisma.deliveryAttempt.findFirst({ where: { orderId, status: "ASSIGNED" } });
    return orderAction("replace-driver", orderId, { headers: admin.cookie, body: { driverId, expectedAttemptId: attempt.id } });
};

// Whether the cookie and the token still get past the sign-in check
const answers = ({ cookie, bearer }) =>
    Promise.all([cookie, bearer].map((headers) => run(headers, () => requireUser()).then(() => 200, (error) => error.status)));
const signInByName = ({ username }) => authApi("POST", "/sign-in/username", { body: { username, password } });

// --- Transitions ---

const states = {
    ACTIVE: {},
    "ACTIVE after an ended ban": { banned: true, banExpires: past() },
    SUSPENDED: suspendedData,
    ARCHIVED: { archivedAt: past() },
    "ARCHIVED while suspended": { ...suspendedData, archivedAt: past() },
};
const allowed = {
    suspend: { ACTIVE: "SUSPENDED", "ACTIVE after an ended ban": "SUSPENDED" },
    reactivate: { SUSPENDED: "ACTIVE" },
    archive: { ACTIVE: "ARCHIVED", "ACTIVE after an ended ban": "ARCHIVED", SUSPENDED: "ARCHIVED" },
    restore: { ARCHIVED: "ACTIVE", "ARCHIVED while suspended": "SUSPENDED" },
};

test("each action works only from its own statuses, and keeps the profile and history", async () => {
    for (const action of actions) {
        for (const [state, data] of Object.entries(states)) {
            const driver = await addDriver(data);
            await prisma.driverProfile.update({ where: { userId: driver.id }, data: { isAvailable: false } });
            const result = allowed[action][state];
            if (!result) {
                await refused(() => change(action, driver.id), 409, "DRIVER_INVALID_TRANSITION");
                continue;
            }
            const start = await snapshot();
            const [old, kept] = [await row(driver.id), await profile(driver.id)];
            const response = await done(action, driver.id);
            assertPrivate(response);
            const after = await row(driver.id);
            assert.deepEqual(response.data, {
                success: true,
                data: { id: driver.id, accountStatus: result, version: after.updatedAt.toISOString() },
            }, `${action} from ${state}`);

            const expected = {
                suspend: { banned: true, banReason: "Breaking the rules", banExpires: null, archivedAt: old.archivedAt },
                reactivate: { banned: false, banReason: null, banExpires: null, archivedAt: null },
                archive: { banned: old.banned, banReason: old.banReason, banExpires: old.banExpires },
                restore: { banned: old.banned, banReason: old.banReason, banExpires: old.banExpires, archivedAt: null },
            }[action];
            assert.deepEqual(Object.fromEntries(Object.keys(expected).map((key) => [key, after[key]])), expected, `${action} from ${state}`);
            if (action === "archive") assert.ok(after.archivedAt);
            assert.deepEqual([after.role, after.name, after.email], [old.role, old.name, old.email]);
            assert.deepEqual(await profile(driver.id), kept);
            assert.equal(await sessions(driver.id), 0);
            // Profiles, passwords, orders, attempts, events and notifications
            const end = await snapshot();
            for (const table of [1, 2, 4, 5, 6, 7]) assert.deepEqual(end[table], start[table]);
        }
    }
});

test("an archived driver keeps their number and delivery history", async () => {
    const driver = await addDriver();
    await addOrder(customer.id, {
        status: "DELIVERED",
        attempts: { create: { attemptNumber: 1, driverId: driver.id, assignedById: admin.id, status: "DELIVERED", completedAt: past() } },
    });
    const read = async () => {
        const { data } = await call(historyRoute, "GET", driver.id, "/history", { headers: admin.cookie });
        const { number, deliveredCount } = await details(driver.id);
        return [number, deliveredCount, data.data];
    };
    const start = await read();
    await done("archive", driver.id);
    assert.deepEqual(await read(), start);
    assert.equal((await details(driver.id)).availability, "UNAVAILABLE");
});

// --- Deliveries in hand ---

test("a driver with a delivery can't be suspended or archived", async () => {
    for (const data of [{}, suspendedData]) {
        const driver = await addDriver(data);
        await addOnTheWay(driver.id);
        const blocked = data.banned ? ["archive"] : ["suspend", "archive"];
        for (const action of blocked) await refused(() => change(action, driver.id), 409, "DRIVER_HAS_ACTIVE_DELIVERY");
    }
});

test("once the delivery is moved to another driver, the first one can be stopped", async () => {
    const [from, to] = [await addDriver(), await addDriver()];
    const order = await addOnTheWay(from.id);
    assert.equal((await replace(order.id, to.id)).status, 200);
    await done("suspend", from.id);
    await refused(() => change("suspend", to.id), 409, "DRIVER_HAS_ACTIVE_DELIVERY");
});

test("a finished delivery doesn't stop a suspension", async () => {
    for (const status of ["DELIVERED", "FAILED", "CANCELLED"]) {
        const driver = await addDriver();
        await addOrder(customer.id, { attempts: { create: { attemptNumber: 1, driverId: driver.id, assignedById: admin.id, status } } });
        await done("suspend", driver.id);
    }
});

// --- Sessions and sign-in ---

async function addSignedInTwice() {
    const driver = await addDriver();
    const result = await signIn(driver.email);
    assert.equal(result.status, 200);
    const devices = [driver, readSession(result)];
    for (const device of devices) assert.deepEqual(await answers(device), [200, 200]);
    assert.equal(await sessions(driver.id), 2);
    return { driver, devices };
}

for (const [block, back] of [["suspend", "reactivate"], ["archive", "restore"]]) {
    test(`${block} signs out every device, ${back} doesn't bring them back`, async () => {
        const { driver, devices } = await addSignedInTwice();
        await done(block, driver.id);
        for (const device of devices) assert.deepEqual(await answers(device), [401, 401]);
        assert.equal((await signIn(driver.email)).status, 403);
        assert.equal((await signInByName(driver)).status, 403);
        assert.equal(await sessions(driver.id), 0);

        await done(back, driver.id);
        for (const device of devices) assert.deepEqual(await answers(device), [401, 401]);
        assert.equal((await signInByName(driver)).status, 200);
    });
}

test("a restored driver who was suspended still can't sign in", async () => {
    const driver = await addDriver();
    await done("suspend", driver.id);
    await done("archive", driver.id);
    await done("restore", driver.id);
    assert.equal((await signIn(driver.email)).status, 403);
    assert.equal((await details(driver.id)).accountStatus, "SUSPENDED");
});

test("a session that survived is refused while the driver is suspended or archived", async () => {
    for (const data of [suspendedData, { archivedAt: past() }]) {
        const driver = await addDriver();
        await prisma.user.update({ where: { id: driver.id }, data });
        assert.deepEqual(await answers(driver), [403, 403]);
        for (const headers of [driver.cookie, driver.bearer]) {
            assert.equal((await authApi("POST", "/update-user", { headers, body: { name: "Changed Name" } })).status, 403);
        }
    }
});

// --- Who can do it, and what can be sent ---

test("only an active admin from a trusted origin can change a driver", async () => {
    const driver = await addDriver();
    const expected = await review(driver.id);
    const version = await switchVersion(driver.id);
    const operations = [
        ...actions.map((action) => (headers) => act(action, driver.id, { headers, body: actionBody(action, expected) })),
        (headers) => setSwitch(driver.id, false, { headers, version }),
    ];
    const { cookie, origin } = admin.cookie;
    const others = [];
    for (const data of [{}, { role: "driver" }, { role: "admin", banned: true }, { role: "admin", archivedAt: past() }]) {
        others.push(await signUp(data));
    }
    for (const operation of operations) {
        for (const headers of [{}, { authorization: "Bearer made-up" }, { cookie, origin, authorization: "Bearer made-up" }]) {
            assertPrivate(await refused(() => operation(headers), 401));
        }
        for (const headers of [{ cookie }, { cookie, origin: "https://evil.example" }, { cookie, origin: "null" }]) {
            await refused(() => operation(headers), 403);
        }
        for (const user of others) {
            for (const headers of [user.cookie, user.bearer]) await refused(() => operation(headers), 403);
        }
        for (const headers of [driver.cookie, driver.bearer]) await refused(() => operation(headers), 403);
    }
});

test("a mobile app can do all of it with a Bearer token", async () => {
    const driver = await addDriver();
    assert.equal((await setSwitch(driver.id, false, { headers: admin.bearer })).status, 200);
    for (const action of ["suspend", "reactivate", "archive", "restore"]) {
        assert.equal((await change(action, driver.id, admin.bearer)).status, 200, action);
    }
});

test("bad bodies and extra fields are refused", async () => {
    const driver = await addDriver();
    const expected = await review(driver.id);
    for (const action of actions) {
        const good = actionBody(action, expected);
        const bodies = [
            {}, [], { ...good, expected: undefined }, { ...good, expected: {} },
            { ...good, expected: { ...expected, version: "2026-06-27" } }, { ...good, expected: { ...expected, status: "BUSY" } },
            { ...good, expected: { ...expected, isSuspended: "no" } }, { ...good, expected: { ...expected, extra: 1 } },
            { ...good, userId: admin.id }, { ...good, role: "admin" }, { ...good, archivedAt: null },
            ...(action === "suspend"
                ? [{ expected }, { ...good, reason: "   " }, { ...good, reason: "a".repeat(501) }, { ...good, reason: "a\0b" }]
                : [{ ...good, reason: "Not wanted" }]),
        ];
        for (const body of bodies) await refused(() => act(action, driver.id, { body }), 400);
        const headers = { ...admin.cookie, "content-type": "text/plain" };
        await refused(() => act(action, driver.id, { headers, text: JSON.stringify(good) }), 415);
    }

    const good = { isAvailable: false, expected: { availabilityVersion: await switchVersion(driver.id) } };
    const patch = (options) => () => call(availabilityRoute, "PATCH", driver.id, "/availability", { headers: admin.cookie, ...options });
    for (const body of [
        {}, [], { expected: good.expected }, { isAvailable: false }, { ...good, isAvailable: "false" }, { ...good, isAvailable: null },
        { ...good, expected: {} }, { ...good, expected: { availabilityVersion: "v1" } }, { ...good, expected: { ...good.expected, extra: 1 } },
        { ...good, driverId: "another" }, { ...good, status: "AVAILABLE" },
    ]) {
        await refused(patch({ body }), 400);
    }
    await refused(patch({ headers: { ...admin.cookie, "content-type": "text/plain" }, text: JSON.stringify(good) }), 415);
    await refused(() => act("suspend", "a b", { body: actionBody("suspend", expected) }), 400);
});

test("only drivers are found, and administrator accounts are left alone", async () => {
    const expected = { version: new Date().toISOString(), status: "ACTIVE", isSuspended: false };
    const version = new Date().toISOString();
    for (const { id } of [customer, await addDriver({}, false), await addDriver({ role: "user" }), { id: "does-not-exist" }]) {
        for (const action of actions) await refused(() => act(action, id, { body: actionBody(action, expected) }), 404);
        await refused(() => setSwitch(id, false, { version }), 404);
    }
    for (const role of ["admin,driver", "driver,admin", "user,admin,driver"]) {
        const { id } = await addDriver({ role });
        for (const action of actions) await refused(() => change(action, id), 409, "DRIVER_NOT_MANAGEABLE");
        assert.equal((await details(id)).canManage, false);
    }
    const both = await addDriver({ role: "user,driver" });
    assert.equal((await details(both.id)).canManage, true);
    await done("suspend", both.id);
});

test("an action is refused when what the admin reviewed is no longer true", async () => {
    const driver = await addDriver();
    const opened = await review(driver.id);
    for (const expected of [{ ...opened, status: "SUSPENDED" }, { ...opened, isSuspended: true }]) {
        await refused(() => act("suspend", driver.id, { body: actionBody("suspend", expected) }), 409, "DRIVER_CHANGED");
    }
    const body = { name: "Renamed Driver", expected: { version: opened.version } };
    assert.equal((await call(driverRoute, "PATCH", driver.id, "", { headers: admin.cookie, body })).status, 200);
    for (const action of ["suspend", "archive"]) {
        await refused(() => act(action, driver.id, { body: actionBody(action, opened) }), 409, "DRIVER_CHANGED");
    }
});

// --- Availability ---

test("the switch changes only the switch, also while the driver is busy", async () => {
    const driver = await addDriver();
    await addOnTheWay(driver.id);
    const start = await deliveries();
    const account = await row(driver.id);
    for (const [isAvailable, availability] of [[false, "UNAVAILABLE"], [true, "BUSY"]]) {
        const response = await setSwitch(driver.id, isAvailable);
        assert.equal(response.status, 200, JSON.stringify(response.data));
        assertPrivate(response);
        assert.deepEqual(response.data, {
            success: true,
            data: { id: driver.id, isAvailable, availability, availabilityVersion: await switchVersion(driver.id) },
        });
        assert.deepEqual(await deliveries(), start);
        assert.deepEqual(await row(driver.id), account);
        assert.equal(await sessions(driver.id), 1);
        const shown = await details(driver.id);
        assert.deepEqual([shown.availability, shown.activeCount], [availability, 1]);
    }
});

test("an older version of the switch is refused", async () => {
    const driver = await addDriver();
    const version = await switchVersion(driver.id);
    assert.equal((await setSwitch(driver.id, false, { version })).status, 200);
    await refused(() => setSwitch(driver.id, true, { version }), 409, "DRIVER_CHANGED");
});

test("only an active driver's switch can change", async () => {
    for (const data of [suspendedData, { archivedAt: past() }]) {
        const { id } = await addDriver(data);
        await refused(() => setSwitch(id, false), 409, "DRIVER_NOT_ACTIVE");
    }
});

test("the switch stays as it was through every account action", async () => {
    const driver = await addDriver();
    assert.equal((await setSwitch(driver.id, false)).status, 200);
    const kept = await profile(driver.id);
    for (const action of ["suspend", "reactivate", "archive", "restore"]) {
        await done(action, driver.id);
        assert.deepEqual(await profile(driver.id), kept, action);
    }
    assert.equal((await details(driver.id)).availability, "UNAVAILABLE");
});

// --- Assigning orders and the statistics ---

test("a driver who is off, suspended or archived gets no orders", async () => {
    const [off, suspended, archived, busy] = [await addDriver(), await addDriver(), await addDriver(), await addDriver()];
    assert.equal((await setSwitch(off.id, false)).status, 200);
    await done("suspend", suspended.id);
    await done("archive", archived.id);
    const order = await addReady();
    const onTheWay = await addOnTheWay(busy.id);
    for (const [{ id }, code] of [[off, "DRIVER_UNAVAILABLE"], [suspended, "DRIVER_NOT_ELIGIBLE"], [archived, "DRIVER_NOT_ELIGIBLE"]]) {
        await refused(() => assign(order.id, id), 409, code);
        await refused(() => replace(onTheWay.id, id), 409, code);
    }
    const { data: options } = await driverOptions(order.id, "?limit=100", { headers: admin.cookie });
    assert.deepEqual([suspended, archived].filter(({ id }) => options.data.some((option) => option.id === id)), []);
    assert.equal(options.data.find(({ id }) => id === off.id).availability, "UNAVAILABLE");
});

test("the statistics follow each change", async () => {
    const driver = await addDriver();
    const read = async () => (await send(listRoute, "GET", "/admin/drivers", { headers: admin.cookie })).data.statistics;
    const start = await read();
    const difference = async () => {
        const now = await read();
        return [now.totalDrivers - start.totalDrivers, now.availableDrivers - start.availableDrivers, now.suspendedDrivers - start.suspendedDrivers];
    };
    await setSwitch(driver.id, false);
    assert.deepEqual(await difference(), [0, -1, 0]);
    await setSwitch(driver.id, true);
    await done("suspend", driver.id);
    assert.deepEqual(await difference(), [0, -1, 1]);
    await done("archive", driver.id);
    assert.deepEqual(await difference(), [-1, -1, 0]);
});

// --- Two at once. The test database takes one transaction at a time, so this can't prove what two
// real connections would do ---

const outcomes = (results) => results.map(({ status, data }) => data.code ?? status);
const both = async (first, second) => outcomes(await Promise.all([first(), second()]));

test("a driver is never both stopped and given an order", async () => {
    for (const action of ["suspend", "archive"]) {
        for (const assignFirst of [true, false]) {
            const driver = await addDriver();
            const order = await addReady();
            const expected = await review(driver.id);
            const block = () => act(action, driver.id, { body: actionBody(action, expected) });
            const give = () => assign(order.id, driver.id);
            const results = await both(assignFirst ? give : block, assignFirst ? block : give);
            const [given, stopped] = assignFirst ? results : [results[1], results[0]];
            assert.ok(
                (given === 200 && stopped === "DRIVER_HAS_ACTIVE_DELIVERY") || (given === "DRIVER_NOT_ELIGIBLE" && stopped === 200),
                `${action}: ${results}`,
            );
        }
    }
});

test("switching off while an order is given never leaves a broken state", async () => {
    for (let i = 0; i < 4; i++) {
        const driver = await addDriver();
        const order = await addReady();
        const version = await switchVersion(driver.id);
        const [off, given] = outcomes(await Promise.all([setSwitch(driver.id, false, { version }), assign(order.id, driver.id)]));
        assert.equal(off, 200);
        assert.ok(given === 200 || given === "DRIVER_UNAVAILABLE", String(given));
        assert.equal(await prisma.deliveryAttempt.count({ where: { driverId: driver.id } }), given === 200 ? 1 : 0);
    }
});

test("a replacement and a suspension of the same drivers stay consistent", async () => {
    const [from, to] = [await addDriver(), await addDriver()];
    const order = await addOnTheWay(from.id);
    const expected = await review(to.id);
    const [moved, stopped] = outcomes(
        await Promise.all([replace(order.id, to.id), act("suspend", to.id, { body: actionBody("suspend", expected) })]),
    );
    assert.ok(
        (moved === 200 && stopped === "DRIVER_HAS_ACTIVE_DELIVERY") || (moved === "DRIVER_NOT_ELIGIBLE" && stopped === 200),
        `${moved} ${stopped}`,
    );
});

test("two admins with the same form: only one wins", async () => {
    for (const second of ["suspend", "archive", "edit", "switch"]) {
        const driver = await addDriver();
        const expected = await review(driver.id);
        const version = await switchVersion(driver.id);
        const operations = {
            suspend: () => act("suspend", driver.id, { body: actionBody("suspend", expected) }),
            archive: () => act("archive", driver.id, { body: actionBody("archive", expected) }),
            edit: () => call(driverRoute, "PATCH", driver.id, "", { headers: admin.cookie, body: { name: "Other Admin", expected: { version: expected.version } } }),
            switch: () => setSwitch(driver.id, false, { version }),
        };
        const first = second === "switch" ? operations.switch : operations.suspend;
        const results = outcomes(await Promise.all([first(), operations[second]()]));
        assert.equal(results.filter((result) => result === 200).length, 1, `${second}: ${results}`);
        assert.ok(results.includes("DRIVER_CHANGED"), `${second}: ${results}`);
    }
});

// --- Better Auth's own admin endpoints ---

const adminApi = (path, body, headers = admin.cookie) => authApi("POST", `/admin/${path}`, { headers, body });
// Better Auth words its errors its own way, so only the status counts
async function assertForbidden(request) {
    const start = await snapshot();
    const result = await request();
    assert.equal(result.status, 403, JSON.stringify(result.data));
    assert.deepEqual(await snapshot(), start);
}
const managedPaths = (userId) => [
    ["ban-user", { userId }],
    ["unban-user", { userId }],
    ["update-user", { userId, data: { name: "Changed Name" } }],
    ["update-user", { userId, data: { email: `changed-${userId}@example.com` } }],
    ["update-user", { userId, data: { banned: true } }],
    ["update-user", { userId, data: { banned: false } }],
    ["update-user", { userId, data: { role: "user" } }],
    ["set-role", { userId, role: "user" }],
    ["set-role", { userId, role: "admin" }],
    ["set-role", { userId, role: ["admin", "driver"] }],
    ["set-role", { userId, role: "driver" }],
];

test("managed drivers can't be changed through the admin plugin", async () => {
    const busy = await addDriver();
    await addOnTheWay(busy.id);
    const accounts = [busy, await addDriver(suspendedData), await addDriver({ role: "user,driver" })];
    for (const { id } of accounts) {
        for (const headers of [admin.cookie, admin.bearer]) {
            for (const [path, body] of managedPaths(id)) await assertForbidden(() => adminApi(path, body, headers));
        }
    }
});

test("the admin plugin can't make half a driver", async () => {
    for (const data of [{}, { role: "admin" }]) {
        const { id } = await signUp(data);
        for (const role of ["driver", ["user", "driver"], ["admin", "driver"]]) {
            await assertForbidden(() => adminApi("set-role", { userId: id, role }));
        }
    }
    const { id } = await signUp({ role: "admin" });
    await assertForbidden(() => adminApi("update-user", { userId: id, data: { role: "driver" } }));
    for (const [index, role] of ["driver", ["user", "driver"]].entries()) {
        const body = { email: `made-${index}@example.com`, password, name: "Made Driver", role };
        await assertForbidden(() => adminApi("create-user", body));
    }
});

test("administrators and customers keep what the admin plugin did for them", async () => {
    const person = await signUp();
    assert.equal((await adminApi("set-role", { userId: person.id, role: "admin" })).status, 200);
    const made = { email: "made-user@example.com", password, name: "Made User", role: "user" };
    assert.equal((await adminApi("create-user", made)).status, 200);

    // An admin who also delivers has no driver page to be managed from
    const both = await addDriver({ role: "admin,driver" });
    assert.equal((await adminApi("ban-user", { userId: both.id })).status, 200);
    assert.equal((await adminApi("unban-user", { userId: both.id })).status, 200);
    assert.equal((await adminApi("update-user", { userId: both.id, data: { name: "New Name" } })).status, 200);
    // But their profile can't be left without the driver role
    await assertForbidden(() => adminApi("set-role", { userId: both.id, role: "admin" }));
    assert.equal((await adminApi("set-role", { userId: both.id, role: "driver" })).status, 200);
});
