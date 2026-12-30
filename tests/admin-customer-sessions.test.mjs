import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import {
    accountAction,
    actionBody,
    actions,
    change,
    listCustomers,
    review,
    snapshot,
} from "./admin-customers.helpers.mjs";
import { address, authApi, password, prisma, readSession, signIn, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const { auth } = await load("lib/auth.ts");
const { placeOrder } = await load("shared/_services/place-order.service.ts");

let admin;
const hourAgo = () => new Date(Date.now() - 3_600_000);
const row = (id) => prisma.user.findUnique({ where: { id } });
const sessions = (userId) => prisma.session.count({ where: { userId } });
const signInWith = (email, secret) => authApi("POST", "/sign-in/email", { body: { email, password: secret } });

// Whether the cookie and the token still open the customer's own data
const answers = ({ cookie, bearer }) =>
    Promise.all([cookie, bearer].map(async (headers) => (await address("GET", "", { headers })).status));

// A customer signed in on two devices
async function signUpTwice() {
    const first = await signUp();
    const result = await signIn(first.email);
    assert.equal(result.status, 200);
    const devices = [first, readSession(result)];
    for (const device of devices) assert.deepEqual(await answers(device), [200, 200]);
    assert.equal(await sessions(first.id), 2);
    return { id: first.id, email: first.email, devices };
}

async function assertSignedOut({ id, devices }) {
    assert.equal(await sessions(id), 0);
    for (const device of devices) {
        assert.deepEqual(await answers(device), [401, 401]);
        for (const headers of [device.cookie, device.bearer]) {
            assert.equal((await authApi("GET", "/get-session", { headers })).data, null);
        }
    }
}

const act = async (action, id) => {
    const result = await change(action, id, admin.cookie);
    assert.equal(result.status, 200, `${action}: ${JSON.stringify(result.data)}`);
};

before(async () => {
    admin = await signUp({ role: "admin" });
});
after(() => stop(prisma));

// --- Account actions and sessions ---

test("suspending signs out every device, and reactivating doesn't bring them back", async () => {
    const customer = await signUpTwice();
    const adminSessions = await sessions(admin.id);

    await act("suspend", customer.id);
    await assertSignedOut(customer);
    assert.equal((await signIn(customer.email)).status, 403);
    assert.equal(await sessions(customer.id), 0);

    // The admin who did it stays signed in
    assert.equal(await sessions(admin.id), adminSessions);
    assert.equal((await listCustomers("", { headers: admin.cookie })).status, 200);

    await act("reactivate", customer.id);
    await assertSignedOut(customer);
    const again = await signIn(customer.email);
    assert.equal(again.status, 200);
    assert.deepEqual(await answers(readSession(again)), [200, 200]);
});

test("archiving signs out every device, and restoring doesn't bring them back", async () => {
    const customer = await signUpTwice();
    await act("archive", customer.id);
    await assertSignedOut(customer);
    assert.equal((await signIn(customer.email)).status, 403);

    await act("restore", customer.id);
    await assertSignedOut(customer);
    const again = await signIn(customer.email);
    assert.equal(again.status, 200);
    assert.deepEqual(await answers(readSession(again)), [200, 200]);
});

test("restoring a suspended account doesn't let it sign in until it is reactivated", async () => {
    const customer = await signUp();
    await act("suspend", customer.id);
    await act("archive", customer.id);
    assert.equal((await signIn(customer.email)).status, 403);

    await act("restore", customer.id);
    assert.equal((await signIn(customer.email)).status, 403);
    assert.equal(await sessions(customer.id), 0);

    await act("reactivate", customer.id);
    assert.equal((await signIn(customer.email)).status, 200);
});

test("a blocked customer can't place an order, even past the session check", async () => {
    for (const data of [{ banned: true }, { archivedAt: new Date() }]) {
        const { id } = await signUp(data);
        await assert.rejects(placeOrder({ customerId: id, submissionKey: "blocked", input: {} }), {
            code: "ACCOUNT_NOT_ACTIVE",
        });
        assert.equal(await prisma.order.count({ where: { customerId: id } }), 0);
    }
});

test("another website can't run an account action with the admin's cookie", async () => {
    const customer = await signUp();
    const expected = await review(customer.id, admin.cookie);
    const { cookie } = admin.cookie;
    const start = await snapshot(customer.id);

    for (const action of actions) {
        const body = actionBody(action, expected);
        for (const [headers, status] of [
            [{ cookie }, 403],
            [{ cookie, origin: "https://evil.example" }, 403],
            [{ cookie, origin: "null" }, 403],
            // A made-up token doesn't fall back to the cookie
            [{ ...admin.cookie, authorization: "Bearer made-up" }, 401],
        ]) {
            const result = await accountAction(action, customer.id, { headers, body });
            assert.equal(result.status, status, action);
        }
    }
    assert.deepEqual(await snapshot(customer.id), start);
});

// --- Passwords and sign-up keep working ---

async function resetPassword(customer, newPassword) {
    const asked = await authApi("POST", "/request-password-reset", { body: { email: customer.email } });
    assert.equal(asked.status, 200);
    const { identifier } = await prisma.verification.findFirstOrThrow({
        where: { value: customer.id, identifier: { startsWith: "reset-password:" } },
    });
    const token = identifier.slice("reset-password:".length);
    return authApi("POST", "/reset-password", { body: { newPassword, token } });
}

test("a customer can still reset a forgotten password, which signs them out", async () => {
    const customer = await signUp();
    assert.equal((await resetPassword(customer, "another-password-2")).status, 200);
    assert.deepEqual(await answers(customer), [401, 401]);
    assert.equal((await signInWith(customer.email, password)).status, 401);
    assert.equal((await signInWith(customer.email, "another-password-2")).status, 200);
});

test("a signed in customer can still change their password", async () => {
    const customer = await signUp();
    const body = { currentPassword: password, newPassword: "another-password-3" };
    assert.equal((await authApi("POST", "/change-password", { headers: customer.cookie, body })).status, 200);
    assert.equal((await signInWith(customer.email, "another-password-3")).status, 200);
});

test("a new password doesn't lift a suspension", async () => {
    const customer = await signUp({ banned: true, banReason: "Abuse" });
    assert.equal((await resetPassword(customer, "another-password-4")).status, 200);
    assert.equal((await signInWith(customer.email, "another-password-4")).status, 403);
    const stored = await row(customer.id);
    assert.deepEqual([stored.banned, stored.banReason], [true, "Abuse"]);
});

test("an archived email can't be registered again", async () => {
    const customer = await signUp();
    await act("archive", customer.id);
    for (const email of [customer.email, customer.email.toUpperCase()]) {
        const result = await authApi("POST", "/sign-up/email", { body: { email, password, name: "New Person" } });
        assert.equal(result.status, 422, email);
    }
    assert.equal(await prisma.user.count({ where: { email: customer.email } }), 1);
    assert.notEqual((await row(customer.id)).archivedAt, null);
});

// --- Ended temporary bans ---

const endedBan = () => ({ banned: true, banReason: "Short", banExpires: hourAgo() });
let names = 0;

// An account that can sign in both ways
async function signUpNamed(data) {
    const username = `named_${++names}`;
    const user = await signUp({ ...data, username, displayUsername: username });
    return { ...user, username };
}

// Both ignore the case of what is typed
const ways = {
    email: ({ email }, secret) => signInWith(email.toUpperCase(), secret),
    username: ({ username }, secret) =>
        authApi("POST", "/sign-in/username", { body: { username: username.toUpperCase(), password: secret } }),
};

// Every column, updatedAt too, and the sessions are as they were before the attempt
async function assertRefused(user, secret, status) {
    for (const [name, attempt] of Object.entries(ways)) {
        const start = [await row(user.id), await sessions(user.id)];
        assert.equal((await attempt(user, secret)).status, status, name);
        assert.deepEqual([await row(user.id), await sessions(user.id)], start, name);
    }
}

test("a wrong password changes nothing on an account with an ended ban", async () => {
    await assertRefused(await signUpNamed(endedBan()), "wrong-password-9", 401);
});

test("a wrong password changes nothing on an archived account with an ended ban", async () => {
    await assertRefused(await signUpNamed({ ...endedBan(), archivedAt: new Date() }), "wrong-password-9", 401);
});

test("an archived account with the right password is refused and keeps its suspension", async () => {
    for (const data of [
        endedBan(),
        { banned: true, banReason: "Abuse" },
        { banned: true, banReason: "Running", banExpires: new Date(Date.now() + 3_600_000) },
        {},
    ]) {
        await assertRefused(await signUpNamed({ ...data, archivedAt: new Date() }), password, 403);
    }
});

test("a ban that is still running isn't cleared by trying to sign in", async () => {
    const banExpires = new Date(Date.now() + 3_600_000);
    const customer = await signUpNamed({ banned: true, banReason: "Running", banExpires });
    await assertRefused(customer, password, 403);
    await assertRefused(customer, "wrong-password-9", 401);
    const stored = await row(customer.id);
    assert.deepEqual([stored.banned, stored.banExpires], [true, banExpires]);
});

test("an ended ban is cleared by signing in with an email or a username", async () => {
    for (const [name, attempt] of Object.entries(ways)) {
        const customer = await signUpNamed(endedBan());
        const result = await attempt(customer, password);
        assert.equal(result.status, 200, name);
        assert.deepEqual(await answers(readSession(result)), [200, 200], name);
        const { banned, banReason, banExpires } = await row(customer.id);
        assert.deepEqual([banned, banReason, banExpires], [false, null, null], name);
    }
});

test("drivers still sign in with their username, also after a ban has ended", async () => {
    for (const data of [{}, endedBan()]) {
        const driver = await signUpNamed({ ...data, role: "driver" });
        const result = await ways.username(driver, password);
        assert.equal(result.status, 200);
        const { cookie, bearer } = readSession(result);
        for (const headers of [cookie, bearer]) {
            assert.equal((await authApi("GET", "/get-session", { headers })).data.user.id, driver.id);
        }
        assert.equal((await row(driver.id)).banned, false);
    }
});

// The new suspension lands after the password was accepted, before the ended ban is cleared
test("a suspension saved right after the password check isn't undone", async (t) => {
    const context = await auth.$context;
    const { verify } = context.password;
    t.after(() => (context.password.verify = verify));

    for (const [name, attempt] of Object.entries(ways)) {
        const customer = await signUpNamed(endedBan());
        let suspendedMeanwhile = false;
        context.password.verify = async (input) => {
            const isRight = await verify(input);
            await prisma.user.update({ where: { id: customer.id }, data: { banned: true, banReason: "New", banExpires: null } });
            suspendedMeanwhile = true;
            return isRight;
        };

        assert.equal((await attempt(customer, password)).status, 403, name);
        assert.equal(suspendedMeanwhile, true, "Better Auth no longer checks the password this way");
        const stored = await row(customer.id);
        assert.deepEqual([stored.banned, stored.banReason, stored.banExpires], [true, "New", null], name);
        // Only the one from signing up
        assert.equal(await sessions(customer.id), 1, name);
    }
});

// The admin plugin reads the account, then writes. The new suspension lands between the two
test("a suspension saved during a sign-in isn't undone by an ended ban", async (t) => {
    const customer = await signUp({ banned: true, banExpires: hourAgo() });
    const { internalAdapter } = await auth.$context;
    const findUserById = internalAdapter.findUserById;
    let suspendedMeanwhile = false;
    internalAdapter.findUserById = async (id) => {
        const user = await findUserById(id);
        await prisma.user.update({ where: { id }, data: { banned: true, banReason: "New", banExpires: null } });
        suspendedMeanwhile = true;
        return user;
    };
    t.after(() => (internalAdapter.findUserById = findUserById));

    const result = await signIn(customer.email);
    assert.equal(suspendedMeanwhile, true, "Better Auth no longer reads the account this way");
    assert.equal(result.status, 403);
    const stored = await row(customer.id);
    assert.deepEqual([stored.banned, stored.banReason, stored.banExpires], [true, "New", null]);
    // Only the one from signing up
    assert.equal(await sessions(customer.id), 1);
});

// --- Better Auth's own admin endpoints ---

const adminApi = (path, body, headers = admin.cookie) => authApi("POST", `/admin/${path}`, { headers, body });

test("customers can't be changed around the customer pages", async () => {
    const customer = await signUp();
    const stopped = await signUp({ banned: true, banReason: "Abuse" });
    const start = [await snapshot(customer.id), await snapshot(stopped.id)];
    for (const headers of [admin.cookie, admin.bearer]) {
        for (const [path, body] of [
            ["ban-user", { userId: customer.id }],
            ["unban-user", { userId: stopped.id }],
            ["update-user", { userId: customer.id, data: { name: "Changed Name" } }],
            ["update-user", { userId: customer.id, data: { email: "changed@example.com" } }],
            ["update-user", { userId: customer.id, data: { banned: true } }],
            ["update-user", { userId: stopped.id, data: { banned: false } }],
        ]) {
            assert.equal((await adminApi(path, body, headers)).status, 403, path);
        }
    }
    assert.deepEqual([await snapshot(customer.id), await snapshot(stopped.id)], start);
});

test("they still work for drivers and other admins", async () => {
    for (const role of ["driver", "admin"]) {
        const { id } = await signUp({ role });
        assert.equal((await adminApi("ban-user", { userId: id })).status, 200, role);
        assert.equal((await row(id)).banned, true);
        assert.equal((await adminApi("unban-user", { userId: id })).status, 200, role);
        assert.equal((await adminApi("update-user", { userId: id, data: { name: "New Name" } })).status, 200, role);
        const stored = await row(id);
        assert.deepEqual([stored.banned, stored.name], [false, "New Name"]);
    }
});

test("deleting users, setting passwords and impersonating are turned off", async () => {
    const customer = await signUp();
    const driver = await signUp({ role: "driver" });
    for (const { id, email } of [customer, driver]) {
        for (const [path, body] of [
            ["remove-user", { userId: id }],
            ["set-user-password", { userId: id, newPassword: "admin-chose-this" }],
            ["impersonate-user", { userId: id }],
        ]) {
            assert.equal((await adminApi(path, body)).status, 404, path);
        }
        assert.notEqual(await row(id), null);
        assert.equal((await signIn(email)).status, 200);
    }
});
