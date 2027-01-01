// Every account has exactly one role: in the database, in Better Auth's endpoints and in the app's own checks
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { authApi, password, prisma, run, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const guards = await load("lib/api-auth.ts");

let admin;
before(async () => {
    admin = await signUp({ role: "admin" });
});
after(() => stop(prisma));

const adminApi = (path, body, headers = admin.cookie) => authApi("POST", `/admin/${path}`, { headers, body });
const answer = (headers, guard) => run(headers, guard).then(() => 200, (error) => error.status);
const roles = async () => (await prisma.user.findMany({ orderBy: { id: "asc" }, select: { id: true, role: true } }));
const setRawRole = (id, role) => prisma.$executeRaw`UPDATE "user" SET "role" = ${role} WHERE "id" = ${id}`;

// "toString" and the like are on every object, the admin plugin takes them for roles
const invalidRoles = [
    "", " ", "superuser", "Admin", "admin ", "user,admin", "admin,driver", "user,driver,admin",
    "toString", "constructor", "__proto__", [], ["user", "admin"], ["admin", "driver"], ["toString"], null,
];

const askAsAdmin = () => guards.requireAdmin("staff.manage");
const changeAsAdmin = () => guards.requireAdminMutation("staff.manage");

test("each of the three first roles gets only its own access", async () => {
    for (const role of ["admin", "user", "driver"]) {
        const { id, cookie, bearer } = await signUp({ role });
        for (const headers of [cookie, bearer]) {
            assert.equal(await answer(headers, guards.requireUser), 200);
            assert.equal(await answer(headers, askAsAdmin), role === "admin" ? 200 : 403);
            assert.equal(await answer(headers, guards.requireCustomer), role === "user" ? 200 : 403);
            assert.equal(await answer(headers, changeAsAdmin), role === "admin" ? 200 : 403);
            assert.equal(await answer(headers, guards.requireCustomerMutation), role === "user" ? 200 : 403);
        }
        assert.equal((await prisma.user.findUnique({ where: { id } })).role, role);
    }
});

test("the database refuses every other value", async () => {
    const { id } = await signUp();
    for (const role of [...invalidRoles.filter((role) => typeof role === "string"), null]) {
        await assert.rejects(setRawRole(id, role), JSON.stringify(role));
        await assert.rejects(prisma.user.update({ where: { id }, data: { role } }), JSON.stringify(role));
    }
    assert.equal((await prisma.user.findUnique({ where: { id } })).role, "user");
});

test("signing up always makes a customer, whatever is sent", async () => {
    const sent = ["admin", "driver", "user,admin", ["admin"], null, ""];
    for (const [index, role] of sent.entries()) {
        const body = { email: `signup-${index}@example.com`, password, name: "Test User", role };
        await authApi("POST", "/sign-up/email", { body });
    }
    const made = await prisma.user.findMany({ where: { email: { startsWith: "signup-" } }, select: { role: true } });
    assert.deepEqual(made.map(({ role }) => role), made.map(() => "user"));

    const { status } = await authApi("POST", "/sign-up/email", { body: { email: "plain@example.com", password, name: "Plain User" } });
    assert.equal(status, 200);
    assert.equal((await prisma.user.findUnique({ where: { email: "plain@example.com" } })).role, "user");
});

test("the admin plugin refuses invalid and multiple roles", async () => {
    const target = await signUp();
    const start = await roles();
    for (const [index, role] of invalidRoles.entries()) {
        const account = { email: `invalid-${index}@example.com`, password, name: "Made User" };
        for (const [path, body] of [
            ["create-user", { ...account, role }],
            ["create-user", { ...account, data: { role } }],
            ["set-role", { userId: target.id, role }],
            ["update-user", { userId: admin.id, data: { role } }],
        ]) {
            const { status } = await adminApi(path, body);
            assert.equal(status, 400, `${path} ${JSON.stringify(role)}`);
        }
    }
    assert.deepEqual(await roles(), start);
});

test("an admin can't make a driver there, not even by another way of sending the role", async () => {
    const account = { email: "half-driver@example.com", password, name: "Half Driver" };
    for (const body of [{ ...account, role: "driver" }, { ...account, role: ["driver"] }, { ...account, data: { role: "driver" } }]) {
        assert.equal((await adminApi("create-user", body)).status, 403);
    }
    assert.equal(await prisma.user.count({ where: { email: account.email } }), 0);
});

test("the plugin still makes customers, but nobody becomes staff through it", async () => {
    const email = "made-user@example.com";
    assert.equal((await adminApi("create-user", { email, password, name: "Made User", role: "user" })).status, 200);
    assert.equal((await prisma.user.findUnique({ where: { email } })).role, "user");

    const person = await signUp();
    const start = await roles();
    for (const role of ["admin", ["admin"], "manager", "cashier", "menu_manager", "accountant"]) {
        const account = { email: "made-staff@example.com", password, name: "Made Staff" };
        for (const [path, body] of [
            ["create-user", { ...account, role }],
            ["create-user", { ...account, data: { role } }],
            ["set-role", { userId: person.id, role }],
        ]) {
            assert.equal((await adminApi(path, body)).status, 403, `${path} ${role}`);
        }
    }
    assert.deepEqual(await roles(), start);
});

test("nobody but an admin can set a role", async () => {
    const target = await signUp();
    for (const [headers, status] of [[{}, 401], [target.bearer, 403], [(await signUp({ role: "driver" })).bearer, 403]]) {
        assert.equal((await adminApi("set-role", { userId: target.id, role: "admin" }, headers)).status, status);
    }
    // The profile endpoint of their own refuses it too
    await authApi("POST", "/update-user", { headers: target.bearer, body: { name: "New Name", role: "admin" } });
    assert.equal((await prisma.user.findUnique({ where: { id: target.id } })).role, "user");
});

// Keep this last, it takes the constraint away
test("an invalid role gets no access, even if one reached the database", async () => {
    await prisma.$executeRaw`ALTER TABLE "user" DROP CONSTRAINT "user_role_check"`;
    for (const role of ["user,admin", "admin,driver", "superuser", ""]) {
        const { id, cookie, bearer } = await signUp();
        await setRawRole(id, role);
        for (const headers of [cookie, bearer]) {
            for (const guard of Object.values(guards)) assert.equal(await answer(headers, guard), 403, `${role} ${guard.name}`);
            assert.equal((await authApi("POST", "/update-user", { headers, body: { name: "Changed" } })).status, 403);
            assert.equal((await adminApi("set-role", { userId: id, role: "admin" }, headers)).status, 403);
        }
    }
});
