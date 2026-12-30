import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import {
    accountAction,
    actionBody,
    actions,
    addCustomer,
    assertPrivate,
    change,
    editCustomer,
    review,
    snapshot,
} from "./admin-customers.helpers.mjs";
import { addOrder, place, prisma, signUp } from "./helpers.mjs";
import { stop } from "./setup.mjs";

let admin;
let otherAdmin;
let driverId;
const inAnHour = () => new Date(Date.now() + 3_600_000);
const suspended = { banned: true, banReason: "Abuse" };
const archived = () => ({ archivedAt: new Date("2026-03-01T10:00:00.000Z") });

const row = (id) => prisma.user.findUnique({ where: { id } });
const ban = ({ banned, banReason, banExpires }) => ({ banned, banReason, banExpires });
const isStillBanned = ({ banned, banExpires }) => banned && (banExpires === null || banExpires > new Date());

async function changed(action, id, headers = admin.cookie) {
    const start = await row(id);
    const result = await change(action, id, headers);
    assert.equal(result.status, 200, `${action}: ${JSON.stringify(result.data)}`);
    assertPrivate(result);

    const end = await row(id);
    assert.deepEqual(result.data, {
        success: true,
        data: {
            id,
            accountStatus: end.archivedAt ? "ARCHIVED" : isStillBanned(end) ? "SUSPENDED" : "ACTIVE",
            version: end.updatedAt.toISOString(),
        },
    });
    assert.notEqual(end.updatedAt.toISOString(), start.updatedAt.toISOString());
    // An account action never touches who the person is
    for (const field of ["id", "number", "name", "email", "phoneNumber", "role", "createdAt"]) {
        assert.deepEqual(end[field], start[field], field);
    }
    return { start, end, status: result.data.data.accountStatus };
}

// Checks the answer, and that nothing was written and nobody was signed out
async function refused(id, request, status, code) {
    const start = await snapshot(id);
    const result = await request();
    assert.equal(result.status, status, JSON.stringify(result.data));
    if (code) assert.equal(result.data.code, code);
    assertPrivate(result);
    assert.deepEqual(await snapshot(id), start);
    return result;
}

const send = (action, id, expected, headers = admin.cookie) => () =>
    accountAction(action, id, { headers, body: actionBody(action, expected) });

// The account as an admin saw it, then something else happens, then they confirm
async function staleAfter(data, action, meanwhile, status = 409, code = "CUSTOMER_CHANGED") {
    const { id } = await addCustomer(data);
    const expected = await review(id, admin.cookie);
    await meanwhile(id);
    await refused(id, send(action, id, expected), status, code);
    return row(id);
}

before(async () => {
    admin = await signUp({ role: "admin" });
    otherAdmin = await signUp({ role: "admin" });
    driverId = (await addCustomer({ role: "driver" })).id;
    await prisma.driverProfile.create({ data: { userId: driverId } });
});
after(() => stop(prisma));

test("suspending saves the trimmed reason with no end date", async () => {
    const { id } = await addCustomer();
    const expected = await review(id, admin.cookie);
    const reason = "  Fake orders\nAsked to stop\tتكرار الطلبات  ";
    const result = await accountAction("suspend", id, { headers: admin.cookie, body: { reason, expected } });
    assert.deepEqual([result.status, result.data.data.accountStatus], [200, "SUSPENDED"]);
    assert.deepEqual(ban(await row(id)), { banned: true, banReason: reason.trim(), banExpires: null });
});

test("reactivating clears the suspension", async () => {
    const { id } = await addCustomer({ ...suspended, banExpires: inAnHour() });
    const { end, status } = await changed("reactivate", id);
    assert.equal(status, "ACTIVE");
    assert.deepEqual(ban(end), { banned: false, banReason: null, banExpires: null });
});

test("archiving sets the time, keeps the suspension and restoring clears only that", async () => {
    for (const [data, restoredStatus] of [
        [{}, "ACTIVE"],
        [suspended, "SUSPENDED"],
        [{ ...suspended, banExpires: inAnHour() }, "SUSPENDED"],
    ]) {
        const { id } = await addCustomer(data);
        const from = Date.now();
        const archive = await changed("archive", id);
        assert.equal(archive.status, "ARCHIVED");
        assert.ok(archive.end.archivedAt.getTime() >= from && archive.end.archivedAt.getTime() <= Date.now());
        assert.deepEqual(ban(archive.end), ban(archive.start));

        const restore = await changed("restore", id);
        assert.equal(restore.status, restoredStatus);
        assert.equal(restore.end.archivedAt, null);
        assert.deepEqual(ban(restore.end), ban(archive.start));
    }
});

test("an ended temporary ban doesn't stand in the way of archiving, and stays as it was", async () => {
    const data = { ...suspended, banExpires: new Date(Date.now() - 1000) };
    const { id } = await addCustomer(data);
    assert.deepEqual((await changed("archive", id)).status, "ARCHIVED");
    const { end, status } = await changed("restore", id);
    assert.equal(status, "ACTIVE");
    assert.deepEqual(ban(end), data);
});

test("a mobile app can run every action with a Bearer token", async () => {
    const { id } = await addCustomer();
    for (const action of ["suspend", "reactivate", "archive", "restore"]) await changed(action, id, admin.bearer);
});

test("an action is refused when the status doesn't allow it", async () => {
    for (const [data, action] of [
        [suspended, "suspend"],
        [{}, "reactivate"],
        [archived(), "archive"],
        [{}, "restore"],
        [suspended, "restore"],
        [archived(), "reactivate"],
        [{ ...archived(), ...suspended }, "reactivate"],
        [archived(), "suspend"],
    ]) {
        const { id } = await addCustomer(data);
        const expected = await review(id, admin.cookie);
        await refused(id, send(action, id, expected), 409, "CUSTOMER_INVALID_TRANSITION");
    }
});

test("a suspension needs a reason of a sensible length", async () => {
    const { id } = await addCustomer();
    const expected = await review(id, admin.cookie);
    const suspend = (body) => () => accountAction("suspend", id, { headers: admin.cookie, body });
    for (const reason of [undefined, null, "", "   ", "\n\t", "a".repeat(501), "Nul\0here", "Bell\u0007", 5]) {
        await refused(id, suspend({ reason, expected }), 400);
    }
    const longest = await suspend({ reason: ` ${"a".repeat(500)} `, expected })();
    assert.equal(longest.status, 200);
});

test("every action refuses a body that isn't exactly what it asks for", async () => {
    const { id } = await addCustomer();
    const expected = await review(id, admin.cookie);
    for (const action of actions) {
        const good = actionBody(action, expected);
        const post = (options) => () => accountAction(action, id, options);
        for (const body of [
            {},
            { ...good, expected: undefined },
            { ...good, status: "ACTIVE" },
            { ...good, banExpires: null },
            { ...good, userId: "another" },
            ...[
                { version: "yesterday" },
                { version: "2026-01-01" },
                { version: undefined },
                { status: "DELETED" },
                { status: undefined },
                { isSuspended: "false" },
                { isSuspended: undefined },
                { role: "user" },
            ].map((wrong) => ({ ...good, expected: { ...expected, ...wrong } })),
        ]) {
            await refused(id, post({ headers: admin.cookie, body }), 400);
        }
        const json = { ...admin.cookie, "content-type": "application/json" };
        await refused(id, post({ headers: json, text: "{not json" }), 400);
        const plain = { ...admin.cookie, "content-type": "text/plain" };
        await refused(id, post({ headers: plain, text: JSON.stringify(good) }), 415);
    }
});

test("only plain customers can be suspended, reactivated, archived or restored", async () => {
    const expected = { version: new Date().toISOString(), status: "ACTIVE", isSuspended: false };
    const targets = [
        [{ role: "admin" }, 404],
        [{ role: "driver" }, 404],
        [{ role: null }, 404],
        [{ role: "user,driver" }, 409, "CUSTOMER_NOT_EDITABLE"],
        [{ role: "admin,user" }, 409, "CUSTOMER_NOT_EDITABLE"],
    ];
    for (const action of actions) {
        for (const [data, status, code] of targets) {
            const { id } = await addCustomer(data);
            await refused(id, send(action, id, expected), status, code);
        }
        await refused(admin.id, send(action, admin.id, expected), 404);
        await refused("does-not-exist", send(action, "does-not-exist", expected), 404);
        await refused("a.b", send(action, "a.b", expected), 400);

        // Not even themselves, when the admin also orders
        await prisma.user.update({ where: { id: admin.id }, data: { role: "user,admin" } });
        await refused(admin.id, send(action, admin.id, expected), 409, "CUSTOMER_NOT_EDITABLE");
        await prisma.user.update({ where: { id: admin.id }, data: { role: "admin" } });
    }
});

test("no action deletes a customer, an order or an address, or changes them", async () => {
    const { id, email } = await addCustomer({ phoneNumber: "01012121212" });
    await prisma.address.create({ data: { ...place, customerId: id } });
    await addOrder(id, { status: "DELIVERED" });
    const [, , orders, addresses] = await snapshot(id);
    const users = await prisma.user.count();

    for (const action of ["suspend", "archive", "restore", "reactivate"]) await changed(action, id);

    const [user, , endOrders, endAddresses] = await snapshot(id);
    assert.deepEqual([endOrders, endAddresses], [orders, addresses]);
    assert.equal(user.email, email);
    assert.equal(await prisma.user.count(), users);
});

// --- Orders that still need work ---

async function addFailedOrder(customerId, ...resolutions) {
    const order = await addOrder(customerId, { status: "FAILED_DELIVERY" });
    for (const [index, resolution] of resolutions.entries()) {
        await prisma.deliveryAttempt.create({
            data: {
                orderId: order.id,
                driverId,
                assignedById: admin.id,
                attemptNumber: index + 1,
                status: "FAILED",
                failureReason: "NO_ANSWER",
                resolution,
            },
        });
    }
    return order;
}

const refusesArchive = async (id) => {
    const expected = await review(id, admin.cookie);
    await refused(id, send("archive", id, expected), 409, "CUSTOMER_HAS_ACTIVE_ORDERS");
};

test("a customer with an order still on its way can't be archived", async () => {
    for (const data of [undefined, suspended]) {
        for (const status of ["PENDING", "IN_PROGRESS", "OUT_FOR_DELIVERY"]) {
            const customer = await signUp(data);
            await addOrder(customer.id, { status });
            await refusesArchive(customer.id);
        }
    }
});

test("a failed delivery blocks archiving until it is closed", async () => {
    for (const resolutions of [[], [null], ["REASSIGNED"], ["REASSIGNED", null]]) {
        const { id } = await addCustomer();
        await addFailedOrder(id, ...resolutions);
        await refusesArchive(id);
    }
});

test("finished orders don't block archiving, but one active order among them does", async () => {
    const { id } = await addCustomer();
    for (const status of ["DELIVERED", "REJECTED", "CANCELLED"]) await addOrder(id, { status });
    await addFailedOrder(id, "CLOSED");
    await addFailedOrder(id, "REASSIGNED", "CLOSED");
    const active = await addOrder(id, { status: "PENDING" });
    await refusesArchive(id);

    await prisma.order.update({ where: { id: active.id }, data: { status: "CANCELLED" } });
    assert.equal((await changed("archive", id)).status, "ARCHIVED");
});

test("an active order doesn't block suspending, and isn't touched by it", async () => {
    const { id } = await addCustomer();
    await addOrder(id, { status: "OUT_FOR_DELIVERY" });
    const [, , orders] = await snapshot(id);
    await changed("suspend", id);
    assert.deepEqual((await snapshot(id))[2], orders);
});

// --- Confirming something that changed in the meantime ---
// The test database takes one transaction at a time, so these can't prove what two at once would do

test("the second admin to confirm the same suspension is refused", async () => {
    const { id } = await addCustomer();
    const expected = await review(id, admin.cookie);
    const first = await accountAction("suspend", id, { headers: admin.cookie, body: { reason: "First", expected } });
    assert.equal(first.status, 200);
    const second = () => accountAction("suspend", id, { headers: otherAdmin.cookie, body: { reason: "Second", expected } });
    const result = await refused(id, second, 409, "CUSTOMER_CHANGED");
    assert.equal(result.data.error, "The customer was changed by someone else");
    assert.equal((await row(id)).banReason, "First");
});

test("a suspended account that was reactivated in the meantime isn't archived", async () => {
    const end = await staleAfter(suspended, "archive", (id) => changed("reactivate", id, otherAdmin.cookie));
    assert.deepEqual([end.banned, end.archivedAt], [false, null]);
});

test("an archived account isn't reactivated by a dialog opened before", async () => {
    const end = await staleAfter(suspended, "reactivate", (id) => changed("archive", id, otherAdmin.cookie));
    assert.deepEqual([end.banned, end.banReason, end.archivedAt !== null], [true, "Abuse", true]);
});

test("an account can't be restored twice", async () => {
    const end = await staleAfter(archived(), "restore", (id) => changed("restore", id, otherAdmin.cookie));
    assert.equal(end.archivedAt, null);
});

test("a version from before any change is refused, even when the status is the same again", async () => {
    const around = (...steps) => async (id) => {
        for (const step of steps) await changed(step, id, otherAdmin.cookie);
    };
    await staleAfter({}, "suspend", around("suspend", "reactivate"));
    await staleAfter({}, "archive", around("archive", "restore"));
    await staleAfter(suspended, "reactivate", around("reactivate", "suspend"));
    await staleAfter(archived(), "restore", around("restore", "archive"));

    // An edit of the profile counts as a change too
    await staleAfter({ name: "Old Name" }, "suspend", async (id) => {
        const body = { name: "New Name", expected: { name: "Old Name", phoneNumber: null } };
        assert.equal((await editCustomer(id, { headers: otherAdmin.cookie, body })).status, 200);
    });
});

test("a role given after the review stops the action", async () => {
    const setRole = (role) => (id) => prisma.user.update({ where: { id }, data: { role } });
    await staleAfter({}, "suspend", setRole("user,driver"), 409, "CUSTOMER_NOT_EDITABLE");
    await staleAfter({}, "archive", setRole("admin,user"), 409, "CUSTOMER_NOT_EDITABLE");
    await staleAfter({}, "suspend", setRole("driver"), 404, null);
});

test("a temporary ban that ends after the review needs a new look", async () => {
    // Moves the end into the past the way time does: the row's version stays the same
    const end = (id) =>
        prisma.$executeRaw`UPDATE "user" SET "banExpires" = "banExpires" - interval '2 hours' WHERE "id" = ${id}`;
    for (const action of ["reactivate", "archive"]) {
        const { id } = await addCustomer({ ...suspended, banExpires: inAnHour() });
        const expected = await review(id, admin.cookie);
        await end(id);
        assert.deepEqual(await review(id, admin.cookie), { ...expected, status: "ACTIVE", isSuspended: false });
        await refused(id, send(action, id, expected), 409, "CUSTOMER_CHANGED");
    }
});

test("a refused stale action leaves the customer signed in", async () => {
    const customer = await signUp();
    const expected = await review(customer.id, admin.cookie);
    await prisma.user.update({ where: { id: customer.id }, data: { name: "Changed Since" } });
    await refused(customer.id, send("archive", customer.id, expected), 409, "CUSTOMER_CHANGED");
    assert.equal(await prisma.session.count({ where: { userId: customer.id } }), 1);
});

test("of two confirmations sent together, one is saved and the other refused", async () => {
    const { id } = await addCustomer();
    const expected = await review(id, admin.cookie);
    const results = await Promise.all(
        [admin, otherAdmin].map((who) => send("suspend", id, expected, who.cookie)()),
    );
    assert.deepEqual(results.map(({ status }) => status).sort(), [200, 409]);
});
