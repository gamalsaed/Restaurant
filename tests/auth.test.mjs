import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import {
    accountActions,
    addAddress,
    address,
    addressActions,
    addZone,
    authApi,
    checkoutActions,
    details,
    notificationActions,
    notifications,
    password,
    place,
    prisma,
    readSession,
    run,
    signIn,
    signUp,
} from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

// Every customer operation must answer the same way for an account that isn't allowed
async function expectAllRefused(headers, status) {
    const body = { label: "Changed" };
    const results = [
        await address("GET", "", { headers }),
        await address("POST", "", { headers, body: place }),
        await address("PATCH", "?id=any", { headers, body }),
        await address("DELETE", "?id=any", { headers }),
        await notifications("GET", "", { headers }),
        await notifications("PATCH", "?id=any", { headers }),
    ];
    assert.deepEqual(results.map((result) => result.status), Array(results.length).fill(status));
}

const accountService = await load("app/[locale]/(customer)/account/_services/account.service.ts");

async function expectActionsRefused(headers, { href, error, status }) {
    const goesTo = (page) => (thrown) => thrown.href === page;
    await assert.rejects(run(headers, () => accountActions.deleteAddress("any")), goesTo(href));
    await assert.rejects(run(headers, () => accountService.getUser()), goesTo(href));
    const values = { ...place, ...details };
    for (const source of ["account", "checkout"]) {
        assert.deepEqual(await run(headers, () => addressActions.createAddress(values, source)), { error });
    }
    assert.deepEqual(await run(headers, () => addressActions.updateAddress("any", values)), { error });
    await assert.rejects(run(headers, () => checkoutActions.getSavedAddresses()), { status });
    assert.deepEqual(await run(headers, () => notificationActions.markAsRead("any")), { error: "failed" });
}

before(() => addZone(0, 10, 20));
after(() => stop(prisma));

test("missing or invalid credentials give 401", async () => {
    const { rawToken } = await signUp();
    await expectAllRefused({}, 401);
    await expectAllRefused({ authorization: "Bearer made-up" }, 401);
    await expectAllRefused({ authorization: "Bearer made.up" }, 401);
    await expectAllRefused({ cookie: "better-auth.session_token=made.up" }, 401);
    await expectAllRefused({ authorization: `Bearer ${rawToken}` }, 401);
    await expectActionsRefused({}, { href: "/sign-in", error: "unauthorized", status: 401 });
});

test("expired and revoked sessions give 401", async () => {
    const expired = await signUp();
    await prisma.session.updateMany({ where: { userId: expired.id }, data: { expiresAt: new Date(0) } });
    await expectAllRefused(expired.bearer, 401);

    const expiredCookie = await signUp();
    await prisma.session.updateMany({ where: { userId: expiredCookie.id }, data: { expiresAt: new Date(0) } });
    await expectAllRefused(expiredCookie.cookie, 401);

    const revoked = await signUp();
    await prisma.session.deleteMany({ where: { userId: revoked.id } });
    await expectAllRefused(revoked.bearer, 401);
    await expectAllRefused(revoked.cookie, 401);
});

test("mobile flow: sign in, use the token without cookies, sign out", async () => {
    const { email } = await signUp();
    const { bearer } = readSession(await signIn(email));
    assert.equal((await address("GET", "", { headers: bearer })).status, 200);
    assert.equal((await authApi("POST", "/sign-out", { headers: bearer, body: {} })).status, 200);
    await expectAllRefused(bearer, 401);
});

for (const type of ["cookie", "bearer"]) {
    test(`an active customer manages their own addresses with a ${type}`, async () => {
        const { [type]: headers, id: customerId } = await signUp();
        const created = await address("POST", "", { headers, body: place });
        assert.equal(created.status, 201);
        const { id } = created.data.address;
        assert.equal((await address("GET", "", { headers })).data.addresses[0].id, id);
        assert.equal((await address("PATCH", `?id=${id}`, { headers, body: { label: "Work" } })).data.address.label, "Work");
        assert.equal((await prisma.address.findUnique({ where: { id } })).customerId, customerId);
        assert.equal((await address("DELETE", `?id=${id}`, { headers })).status, 200);
    });
}

test("another customer's address can't be read, changed or deleted", async () => {
    const owner = await signUp();
    const other = await signUp();
    const id = await addAddress(owner);

    assert.deepEqual((await address("GET", "", { headers: other.bearer })).data.addresses, []);
    assert.equal((await address("PATCH", `?id=${id}`, { headers: other.bearer, body: { label: "Mine" } })).status, 404);
    assert.equal((await address("DELETE", `?id=${id}`, { headers: other.bearer })).status, 404);

    assert.deepEqual(await run(other.cookie, () => checkoutActions.getSavedAddresses()), []);
    const failed = { error: "failed" };
    const update = await run(other.cookie, () => addressActions.updateAddress(id, { ...place, ...details, label: "Mine" }));
    assert.deepEqual(update, { error: "not-found" });
    assert.deepEqual(await run(other.cookie, () => accountActions.deleteAddress(id)), failed);

    const saved = await prisma.address.findUnique({ where: { id } });
    assert.equal(saved.label, "Home");
    assert.equal(saved.customerId, owner.id);
});

test("a customerId from the client is ignored", async () => {
    const user = await signUp();
    const other = await signUp();
    const extra = { customerId: other.id, userId: other.id, role: "admin" };

    const { data } = await address("POST", "", { headers: user.bearer, body: { ...place, ...extra } });
    const { id } = data.address;
    await address("PATCH", `?id=${id}`, { headers: user.bearer, body: { label: "Work", ...extra } });
    await run(user.cookie, () => addressActions.updateAddress(id, { ...place, ...details, ...extra }));
    await run(user.cookie, () => addressActions.createAddress({ ...place, ...details, ...extra }, "account"));
    await run(user.cookie, () => addressActions.createAddress({ ...place, ...details, ...extra }, "checkout"));

    assert.equal(await prisma.address.count({ where: { customerId: user.id } }), 3);
    assert.equal(await prisma.address.count({ where: { customerId: other.id } }), 0);
});

test("customer Server Actions work for an active customer", async () => {
    const { cookie } = await signUp();
    assert.deepEqual(await run(cookie, () => addressActions.createAddress({ ...place, ...details }, "checkout")), { error: null });
    const [{ id }] = await run(cookie, () => checkoutActions.getSavedAddresses());
    await run(cookie, () => accountActions.deleteAddress(id));
    assert.deepEqual(await run(cookie, () => checkoutActions.getSavedAddresses()), []);
});

for (const [name, data] of Object.entries({
    driver: { role: "driver" },
    admin: { role: "admin" },
    "banned customer": { banned: true },
    "temporarily banned customer": { banned: true, banExpires: new Date(Date.now() + 3_600_000) },
    "archived customer": { archivedAt: new Date() },
})) {
    test(`${name} can't use customer operations with an open session`, async () => {
        const { cookie, bearer } = await signUp(data);
        await expectAllRefused(cookie, 403);
        await expectAllRefused(bearer, 403);
        await expectActionsRefused(cookie, { href: "/not-allowed", error: "forbidden", status: 403 });
    });
}

test("requireUser lets drivers and admins in", async () => {
    const { requireUser } = await load("lib/api-auth.ts");
    for (const role of ["driver", "admin"]) {
        const { bearer, id } = await signUp({ role });
        assert.equal((await run(bearer, () => requireUser())).id, id);
    }
});

test("banned and archived accounts can't sign in or use their open session on auth endpoints", async () => {
    for (const data of [{ banned: true }, { archivedAt: new Date() }]) {
        const { email, cookie, bearer, id } = await signUp(data);
        assert.equal((await signIn(email)).status, 403);
        for (const headers of [cookie, bearer]) {
            assert.equal((await authApi("POST", "/update-user", { headers, body: { name: "Changed" } })).status, 403);
            const body = { currentPassword: password, newPassword: "test-password-2" };
            assert.equal((await authApi("POST", "/change-password", { headers, body })).status, 403);
        }
        assert.equal((await prisma.user.findUnique({ where: { id } })).name, "Test User");
        assert.equal((await authApi("POST", "/sign-out", { headers: cookie, body: {} })).status, 200);
    }

    const admin = await signUp({ role: "admin", archivedAt: new Date() });
    assert.equal((await authApi("GET", "/admin/list-users", { headers: admin.bearer })).status, 403);
});

test("a driver can't change their own details, a customer still can", async () => {
    for (const [role, status, name] of [["driver", 403, "Test User"], ["user", 200, "Changed"]]) {
        const { cookie, bearer, id } = await signUp({ role });
        for (const headers of [cookie, bearer]) {
            assert.equal((await authApi("POST", "/update-user", { headers, body: { name: "Changed" } })).status, status, role);
        }
        assert.equal((await prisma.user.findUnique({ where: { id } })).name, name);
    }
});

test("an expired temporary ban no longer blocks", async () => {
    const { email, bearer, id } = await signUp({ banned: true, banExpires: new Date(Date.now() - 1000) });
    assert.equal((await address("GET", "", { headers: bearer })).status, 200);
    assert.equal((await signIn(email)).status, 200);
    assert.equal((await prisma.user.findUnique({ where: { id } })).banned, false);
});

test("sign-up and profile updates can't set a role or account status", async () => {
    const { bearer, id } = await signUp();
    const fields = { role: "admin", banned: true, banExpires: new Date(), archivedAt: new Date() };

    for (const [key, value] of Object.entries(fields)) {
        const email = `escalate-${key.toLowerCase()}@example.com`;
        await authApi("POST", "/sign-up/email", { body: { email, password, name: "Test User", [key]: value } });
        await authApi("POST", "/update-user", { headers: bearer, body: { name: "New Name", [key]: value } });
    }

    const users = await prisma.user.findMany({ where: { OR: [{ id }, { email: { startsWith: "escalate-" } }] } });
    for (const user of users) {
        assert.equal(user.role, "user");
        assert.equal(user.banned, false);
        assert.equal(user.banExpires, null);
        assert.equal(user.archivedAt, null);
    }
});

test("admin endpoints are for admins only", async () => {
    const target = await signUp();
    const setRole = (headers) =>
        authApi("POST", "/admin/set-role", { headers, body: { userId: target.id, role: "admin" } });

    assert.equal((await setRole({})).status, 401);
    assert.equal((await setRole(target.bearer)).status, 403);
    assert.equal((await setRole((await signUp({ role: "driver" })).bearer)).status, 403);

    const admin = await signUp({ role: "admin" });
    // Customers are suspended from the customers page, so the built-in ban is only for the other accounts
    const driver = await signUp({ role: "driver" });
    const ban = await authApi("POST", "/admin/ban-user", { headers: admin.bearer, body: { userId: driver.id } });
    assert.equal(ban.status, 200);
    await expectAllRefused(driver.bearer, 401);
});

test("usernames can't be looked up in public", async () => {
    const { status } = await authApi("POST", "/is-username-available", { body: { username: "driver1" } });
    assert.equal(status, 404);
});
