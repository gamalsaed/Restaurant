// Who may do what in the admin APIs and pages, and the staff page's own rules
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { after, before, test } from "node:test";
import { addNotification, addOrder, authApi, password, prisma, readSession, run, send, signIn, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const permissions = await load("lib/permissions.ts");
const { getAdmin } = await load("app/[locale]/(admin)/_services/admin.service.ts");
const staffRoute = await load("app/api/admin/staff/route.ts");
const memberRoute = await load("app/api/admin/staff/[staffId]/route.ts");
const notificationsRoute = await load("app/api/admin/notifications/route.ts");

const src = path.resolve(import.meta.dirname, "../src");
const allRoles = ["admin", "manager", "cashier", "menu_manager", "accountant", "user", "driver"];

// Written again by hand on purpose, so changing the real list alone fails here
const orders = ["admin", "manager", "cashier"];
const managers = ["admin", "manager"];
const menu = ["admin", "manager", "menu_manager"];
const reports = ["admin", "manager", "accountant"];
const owner = ["admin"];
const allowed = {
    "activity GET": owner,
    "categories GET": menu, "categories POST": menu, "categories PATCH": menu, "categories PUT": menu,
    "categories/[categoryId]/status PATCH": menu,
    "coupons GET": managers, "coupons POST": managers, "coupons/[couponId] PATCH": managers,
    "customers GET": managers, "customers/[customerId] GET": managers, "customers/[customerId] PATCH": managers,
    "customers/[customerId]/orders GET": managers, "customers/[customerId]/archive POST": managers,
    "customers/[customerId]/restore POST": managers, "customers/[customerId]/suspend POST": managers,
    "customers/[customerId]/reactivate POST": managers,
    "delivery-options GET": orders,
    "delivery-trips/[tripId] GET": orders, "delivery-trips/[tripId]/dispatch POST": orders,
    "drivers GET": managers, "drivers POST": managers, "drivers/[driverId] GET": managers, "drivers/[driverId] PATCH": managers,
    "drivers/[driverId]/availability PATCH": managers, "drivers/[driverId]/history GET": managers,
    "drivers/[driverId]/archive POST": managers, "drivers/[driverId]/restore POST": managers,
    "drivers/[driverId]/suspend POST": managers, "drivers/[driverId]/reactivate POST": managers,
    "home GET": managers, "home PATCH": managers, "home/images POST": managers,
    "notifications GET": [...orders, "menu_manager"], "notifications PATCH": [...orders, "menu_manager"],
    "orders/manual POST": orders,
    "settings/zones GET": managers, "settings/zones PATCH": managers, "settings/images GET": managers,
    "reports/lists GET": managers,
    "orders GET": orders, "orders/[orderId] GET": orders, "orders/[orderId]/driver-options GET": orders,
    "orders/[orderId]/accept POST": orders, "orders/[orderId]/reject POST": orders, "orders/[orderId]/assign POST": orders,
    "orders/[orderId]/reassign POST": orders, "orders/[orderId]/replace-driver POST": orders,
    "orders/[orderId]/withdraw-assignment POST": orders,
    "orders/[orderId]/cancel POST": managers, "orders/[orderId]/close-failure POST": managers,
    "products GET": menu, "products POST": menu, "products/publish POST": menu, "products/extras GET": menu,
    "products/images POST": menu, "products/[productId] GET": menu, "products/[productId] PATCH": menu,
    "products/[productId]/archive POST": menu, "products/[productId]/combo-stop POST": menu,
    "products/[productId]/link-all POST": menu, "products/[productId]/publish POST": menu,
    "products/[productId]/verify-price POST": menu,
    "reports GET": reports, "reports/export GET": reports,
    "settings GET": managers, "settings PATCH": managers,
    "staff GET": owner, "staff POST": owner, "staff/[staffId] PATCH": owner,
};

const people = {};
before(async () => {
    for (const role of allRoles) people[role] = await signUp({ role });
});
after(() => stop(prisma));

const list = (options) => send(staffRoute, "GET", "/admin/staff", options);
const create = (body, headers = people.admin.cookie) => send(staffRoute, "POST", "/admin/staff", { headers, body });
const change = (staffId, body, headers = people.admin.cookie) =>
    send(memberRoute, "PATCH", `/admin/staff/${staffId}`, { headers, body, params: { staffId } });
const row = (id) => prisma.user.findUnique({ where: { id } });
const version = async (id) => (await row(id)).updatedAt.toISOString();
// With the version saved now
const changeNow = async (staffId, changes, headers) =>
    change(staffId, { ...changes, expected: { version: await version(staffId) } }, headers);
const sessions = (userId) => prisma.session.count({ where: { userId } });
const newStaff = { name: "Sara Ali", email: "sara@example.com", phoneNumber: "01012345678", role: "cashier" };

// --- Who may do what ---

test("every admin API is open to exactly the roles in the list", async () => {
    const folder = path.join(src, "app/api/admin");
    const found = [];
    for (const file of fs.readdirSync(folder, { recursive: true }).map((name) => name.replaceAll("\\", "/"))) {
        if (!file.endsWith("route.ts")) continue;
        const name = file.replace(/\/?route\.ts$/, "");
        const route = await load(`app/api/admin/${file}`);
        // Ids that no record has, so an allowed request ends without changing anything
        const params = Object.fromEntries([...name.matchAll(/\[(\w+)\]/g)].map(([, key]) => [key, "nothing"]));
        for (const method of ["GET", "POST", "PATCH", "PUT", "DELETE"].filter((method) => route[method])) {
            const key = `${name} ${method}`;
            found.push(key);
            assert.ok(allowed[key], `${key} isn't in the list`);
            for (const role of allRoles) {
                for (const headers of [people[role].cookie, people[role].bearer]) {
                    // The file is text, send() ignores a body it can't read
                    const { status } = await send(route, method, `/admin/${name}`, { headers, params });
                    assert.notEqual(status, 401, `${role} ${key}`);
                    assert.equal(status !== 403, allowed[key].includes(role), `${role} ${key}: ${status}`);
                }
            }
            assert.equal((await send(route, method, `/admin/${name}`, { params })).status, 401, key);
        }
    }
    assert.deepEqual(found.sort(), Object.keys(allowed).sort());
});

test("nothing asked for, or an unknown permission, is a no even for the owner", async () => {
    assert.equal(permissions.can("admin"), false);
    assert.equal(permissions.can("admin", "everything"), false);
    assert.equal(permissions.can("toString", "orders.view"), false);
    const guards = await load("lib/api-auth.ts");
    for (const guard of [guards.requireAdmin, guards.requireAdminMutation]) {
        await assert.rejects(run(people.admin.cookie, () => guard()), { status: 403 });
    }
});

test("a page that isn't theirs sends staff to their own first page, everyone else away", async () => {
    const open = (role, permission) =>
        run(people[role].cookie, () => getAdmin(permission)).then(() => "open", ({ href }) => href);
    for (const role of permissions.staffRoles) {
        for (const permission of permissions.permissions) {
            const expected = permissions.can(role, permission) ? "open" : permissions.getHome(role);
            assert.equal(await open(role, permission), expected, `${role} ${permission}`);
        }
    }
    for (const role of ["user", "driver"]) assert.equal(await open(role, "orders.view"), "/not-allowed");

    // Their first page has to let them in, or they would go around forever
    const needs = { "/admin": "orders.view", "/admin/menu": "menu.manage", "/admin/overview": "reports.view" };
    for (const role of permissions.staffRoles) assert.ok(permissions.can(role, needs[permissions.getHome(role)]), role);
});

test("every admin page asks for a permission", () => {
    const folder = path.join(src, "app/[locale]/(admin)/admin");
    const pages = fs.readdirSync(folder, { recursive: true }).filter((name) => path.basename(name) === "page.tsx");
    assert.ok(pages.length >= 19);
    for (const page of pages) {
        const code = fs.readFileSync(path.join(folder, page), "utf8");
        assert.match(code, /await getAdmin\(("|\.\.\.notificationPermissions)/, page);
    }
});

// --- Better Auth's own endpoints ---

test("staff accounts can't be changed through the admin plugin, not even by an owner", async () => {
    const target = await signUp({ role: "cashier" });
    const otherOwner = await signUp({ role: "admin" });
    const start = [await row(target.id), await row(otherOwner.id)];
    for (const { id } of [target, otherOwner]) {
        for (const [url, body] of [
            ["ban-user", {}], ["unban-user", {}], ["set-role", { role: "user" }], ["set-role", { role: "admin" }],
            ["update-user", { data: { name: "Changed Name" } }], ["update-user", { data: { role: "manager" } }],
            ["update-user", { data: { banned: true } }],
        ]) {
            const { status } = await authApi("POST", `/admin/${url}`, { headers: people.admin.cookie, body: { userId: id, ...body } });
            assert.equal(status, 403, url);
        }
    }
    assert.deepEqual([await row(target.id), await row(otherOwner.id)], start);
});

test("the new roles have nothing in the admin plugin, and can't change their own role", async () => {
    for (const role of ["manager", "cashier", "menu_manager", "accountant"]) {
        const { id, cookie, bearer } = people[role];
        for (const headers of [cookie, bearer]) {
            assert.equal((await authApi("GET", "/admin/list-users", { headers })).status, 403, role);
            const setRole = await authApi("POST", "/admin/set-role", { headers, body: { userId: id, role: "admin" } });
            assert.equal(setRole.status, 403, role);
            await authApi("POST", "/update-user", { headers, body: { role: "admin" } });
            assert.equal((await changeNow(id, { role: "admin" }, headers)).status, 403, role);
        }
        assert.equal((await row(id)).role, role);
    }
});

// --- The staff page ---

test("the list has staff only, without anything private", async () => {
    const { status, headers, data } = await list({ headers: people.admin.bearer });
    assert.equal(status, 200);
    assert.equal(headers.get("cache-control"), "private, no-store");
    assert.ok(data.data.length > 0);
    for (const member of data.data) {
        assert.ok(permissions.isStaffRole(member.role), member.role);
        assert.deepEqual(Object.keys(member).sort(), ["email", "id", "isActive", "name", "phoneNumber", "role", "version"]);
    }
});

test("a new member has no password or session, and signs in after making a password", async () => {
    const { status, data } = await create({ ...newStaff, email: " SARA@example.com " });
    assert.equal(status, 201);
    const { id } = data.data;
    assert.deepEqual([data.data.email, data.data.role, data.data.isActive], ["sara@example.com", "cashier", true]);
    assert.equal(await prisma.account.count({ where: { userId: id } }), 0);
    assert.equal(await sessions(id), 0);
    assert.notEqual((await signIn("sara@example.com")).status, 200);

    // What the link in the "forgot password" email does
    const context = await (await load("lib/auth.ts")).auth.$context;
    await context.internalAdapter.createVerificationValue({
        identifier: "reset-password:staff-token", value: id, expiresAt: new Date(Date.now() + 60_000),
    });
    const reset = await authApi("POST", "/reset-password", { body: { newPassword: password, token: "staff-token" } });
    assert.equal(reset.status, 200);
    const session = await signIn("sara@example.com");
    assert.equal(session.status, 200);
    assert.equal((await send(await load("app/api/admin/orders/route.ts"), "GET", "/admin/orders", { headers: readSession(session).bearer })).status, 200);
});

test("a used email, a wrong role, a password or a missing field is refused", async () => {
    const customer = await signUp();
    const start = await prisma.user.count();
    for (const { email } of [customer, people.driver, people.manager]) {
        const { status, data } = await create({ ...newStaff, email });
        assert.deepEqual([status, data.code], [409, "EMAIL_TAKEN"]);
    }
    const free = { ...newStaff, email: "free@example.com" };
    for (const body of [
        { ...free, role: "user" }, { ...free, role: "driver" }, { ...free, role: "owner" }, { ...free, role: "admin,manager" }, { ...free, role: ["admin"] },
        { ...free, role: undefined }, { ...free, name: "ab" }, { ...free, phoneNumber: "123" }, { ...free, email: "free" },
        { ...free, password }, { ...free, banned: false },
    ]) {
        assert.equal((await create(body)).status, 400, JSON.stringify(body));
    }
    assert.equal(await prisma.user.count(), start);
    assert.equal((await row(customer.id)).role, "user");
});

test("a cookie from another site can't add or change staff", async () => {
    const { cookie } = people.admin.cookie;
    for (const headers of [{ cookie }, { cookie, origin: "https://evil.example.com" }]) {
        assert.equal((await create({ ...newStaff, email: "evil@example.com" }, headers)).status, 403);
        assert.equal((await changeNow(people.cashier.id, { role: "admin" }, headers)).status, 403);
    }
});

test("changing the name keeps the sessions, changing the role ends them", async () => {
    const member = await signUp({ role: "cashier" });
    const named = await changeNow(member.id, { name: "New Name", phoneNumber: "01112345678" });
    assert.deepEqual([named.status, named.data.data.name, named.data.data.phoneNumber], [200, "New Name", "01112345678"]);
    assert.equal(await sessions(member.id), 1);

    const changed = await changeNow(member.id, { role: "accountant" });
    assert.deepEqual([changed.status, changed.data.data.role], [200, "accountant"]);
    assert.equal(await sessions(member.id), 0);
    assert.equal((await list({ headers: member.bearer })).status, 401);
});

test("a role that changed counts on an open session at once", async () => {
    const member = await signUp({ role: "admin" });
    assert.equal((await list({ headers: member.bearer })).status, 200);
    await prisma.user.update({ where: { id: member.id }, data: { role: "cashier" } });
    for (const headers of [member.cookie, member.bearer]) assert.equal((await list({ headers })).status, 403);
});

test("a suspended member is out until they are reactivated, and an old session never comes back", async () => {
    const member = await signUp({ role: "manager" });
    assert.equal((await changeNow(member.id, { isActive: false })).data.data.isActive, false);
    assert.equal(await sessions(member.id), 0);
    assert.equal((await signIn(member.email)).status, 403);

    assert.equal((await changeNow(member.id, { isActive: true })).data.data.isActive, true);
    assert.equal((await list({ headers: member.bearer })).status, 401);
    assert.equal((await signIn(member.email)).status, 200);
    assert.equal((await row(member.id)).role, "manager");
});

test("old versions, empty changes and accounts that aren't staff are refused", async () => {
    const member = await signUp({ role: "cashier" });
    const old = await version(member.id);
    await prisma.user.update({ where: { id: member.id }, data: { name: "Someone Else", updatedAt: new Date(Date.now() + 1000) } });
    const { status, data } = await change(member.id, { role: "manager", expected: { version: old } });
    assert.deepEqual([status, data.code], [409, "STAFF_CHANGED"]);

    assert.equal((await changeNow(member.id, {})).status, 400);
    assert.equal((await changeNow(member.id, { email: "new@example.com" })).status, 400);
    assert.equal((await change(member.id, { role: "manager" })).status, 400);
    for (const role of ["user", "driver"]) {
        assert.equal((await changeNow(people[role].id, { role: "manager" })).status, 404);
        assert.equal((await row(people[role].id)).role, role);
    }
    assert.equal((await change("nothing", { role: "manager", expected: { version: old } })).status, 404);
});

test("an owner can't take away their own access, but can edit their name", async () => {
    const { id, cookie } = await signUp({ role: "admin" });
    for (const changes of [{ role: "manager" }, { isActive: false }]) {
        const { status, data } = await changeNow(id, changes, cookie);
        assert.deepEqual([status, data.code], [409, "STAFF_OWN_ACCESS"]);
    }
    assert.equal((await changeNow(id, { name: "The Owner", role: "admin" }, cookie)).status, 200);
    assert.equal(await sessions(id), 1);
});

test("two owners who stop each other at the same moment leave one owner", async () => {
    for (const changes of [{ isActive: false }, { role: "cashier" }]) {
        for (let turn = 0; turn < 5; turn++) {
            const [first, second] = [await signUp({ role: "admin" }), await signUp({ role: "admin" })];
            const versions = [await version(first.id), await version(second.id)];
            const results = await Promise.all([
                change(second.id, { ...changes, expected: { version: versions[1] } }, first.cookie),
                change(first.id, { ...changes, expected: { version: versions[0] } }, second.cookie),
            ]);
            const statuses = results.map(({ status }) => status);
            assert.equal(statuses.filter((status) => status === 200).length, 1, String(statuses));
            // Their session can be gone already
            assert.ok(statuses.some((status) => status === 403 || status === 401), String(statuses));
            const left = await prisma.user.count({
                where: { id: { in: [first.id, second.id] }, ...permissions.activeWithRole("admin") },
            });
            assert.equal(left, 1);
        }
    }
});

test("an old driver profile with a delivery in hand can't be suspended", async () => {
    const holder = await signUp({ role: "admin", driverProfile: { create: {} } });
    await addOrder(people.user.id, {
        status: "OUT_FOR_DELIVERY",
        attempts: { create: { attemptNumber: 1, driverId: holder.id, assignedById: people.admin.id } },
    });
    const { status, data } = await changeNow(holder.id, { isActive: false });
    assert.deepEqual([status, data.code], [409, "DRIVER_HAS_ACTIVE_DELIVERY"]);
    assert.equal(await sessions(holder.id), 1);
});

// --- Notifications ---

test("staff are found by what they may do, without the blocked ones", async () => {
    const blocked = await signUp({ role: "cashier", banned: true });
    const find = async (permission) =>
        (await prisma.user.findMany({ where: permissions.activeStaffWith(permission), select: { id: true, role: true } }));
    const forOrders = await find("orders.view");
    assert.deepEqual([...new Set(forOrders.map(({ role }) => role))].sort(), [...orders].sort());
    assert.ok(!forOrders.some(({ id }) => id === blocked.id));
    assert.deepEqual([...new Set((await find("menu.manage")).map(({ role }) => role))].sort(), [...menu].sort());
});

test("an old order notification is hidden, not counted and can't be read after the role changed", async () => {
    const member = await signUp({ role: "cashier" });
    const order = await addOrder(people.user.id);
    const { id } = await addNotification(member.id, order.id, "NEW_ORDER", {
        event: { create: { orderId: order.id, action: "CREATED", toStatus: "PENDING" } },
    });
    const feed = () => send(notificationsRoute, "GET", "/admin/notifications?include=combos,outcomes", { headers: member.bearer });
    const read = () => send(notificationsRoute, "PATCH", `/admin/notifications?id=${id}`, { headers: member.bearer });
    assert.equal((await feed()).data.unreadCount, 1);

    await prisma.user.update({ where: { id: member.id }, data: { role: "menu_manager" } });
    const { status, data } = await feed();
    assert.deepEqual([status, data.unreadCount, data.notifications], [200, 0, []]);
    assert.equal((await read()).status, 404);

    await prisma.user.update({ where: { id: member.id }, data: { role: "accountant" } });
    assert.equal((await feed()).status, 403);
});
