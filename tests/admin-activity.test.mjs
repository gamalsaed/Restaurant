// What the staff's changes leave in the history, and GET /api/admin/activity
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { addCategory, addProduct } from "./fixtures.mjs";
import {
    addOrder, adminCategories, adminProduct, adminProducts, categoryStatus, orderAction, prisma, productAction, send, signUp,
} from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const route = await load("app/api/admin/activity/route.ts");
const settingsRoute = await load("app/api/admin/settings/route.ts");
const staffRoute = await load("app/api/admin/staff/[staffId]/route.ts");
const customerRoute = await load("app/api/admin/customers/[customerId]/route.ts");
const suspendCustomerRoute = await load("app/api/admin/customers/[customerId]/suspend/route.ts");
const driverRoute = await load("app/api/admin/drivers/[driverId]/route.ts");
const switchRoute = await load("app/api/admin/drivers/[driverId]/availability/route.ts");
const ownSwitchRoute = await load("app/api/driver/availability/route.ts");

let owner, manager, menuManager, customer, category;
before(async () => {
    owner = await signUp({ role: "admin", name: "Maryam" });
    manager = await signUp({ role: "manager", name: "Omar" });
    menuManager = await signUp({ role: "menu_manager", name: "Sara" });
    customer = await signUp();
});
beforeEach(async () => {
    await prisma.notification.deleteMany();
    await prisma.orderEvent.deleteMany();
    await prisma.order.deleteMany();
    await prisma.comboEvent.deleteMany();
    await prisma.comboItem.deleteMany();
    await prisma.productVariant.deleteMany();
    await prisma.product.deleteMany();
    await prisma.category.deleteMany();
    await prisma.restaurantSettings.deleteMany();
    await prisma.auditEvent.deleteMany();
    category = await addCategory("mains", "الأساسي", "Mains", { displayOrder: 1 });
});
after(() => stop(prisma));

const get = (query = "", headers = owner.cookie) => send(route, "GET", `/admin/activity${query}`, { headers });
const list = async (query) => {
    const { status, data } = await get(query);
    assert.equal(status, 200, JSON.stringify(data));
    return data.data;
};
const items = async (query) => (await list(query)).items;
const done = async (request, status = 200) => {
    const result = await request;
    assert.equal(result.status, status, JSON.stringify(result.data));
    return result.data.data;
};
const open = async (id) => done(adminProduct("GET", id, { headers: owner.cookie }));
const edit = async ({ id, updatedAt }, changes, headers = menuManager.cookie) =>
    adminProduct("PATCH", id, { headers, body: { ...changes, updatedAt } });
const kofta = async (data) => open((await addProduct(category, { slug: "kofta", nameAr: "كفتة", nameEn: "Kofta", basePrice: 100, ...data })).id);
const field = (item, name) => item.changes.find((change) => change.field === name);
// Straight into the table, to choose the time
const addEvent = (createdAt, data) =>
    prisma.auditEvent.create({
        data: { actorId: owner.id, actorName: "Maryam", actorRole: "admin", action: "UPDATED", entity: "PRODUCT", createdAt: new Date(createdAt), ...data },
    });

// ---------- Who, what, when ----------

test("a price change says who, when, from and to", async () => {
    const start = Date.now();
    const product = await kofta();
    await done(edit(product, { basePrice: "120" }));
    const [item, ...more] = await items();
    assert.deepEqual(more, []);
    assert.deepEqual([item.action, item.entity, item.entityId, item.entityName], ["UPDATED", "PRODUCT", product.id, "كفتة"]);
    assert.deepEqual([item.actor, item.isAutomatic], [{ name: "Sara", role: "menu_manager" }, false]);
    assert.deepEqual(field(item, "price"), { field: "price", from: "100.00", to: "120.00" });
    assert.ok(Date.parse(item.createdAt) >= start && Date.parse(item.createdAt) <= Date.now());
});

test("a choice's price has the choice's name", async () => {
    const product = await kofta({ basePrice: null, variantType: "SIZE", variants: { big: { nameAr: "كبير", nameEn: "Large", price: 60 } } });
    const [{ id }] = product.variants;
    await done(edit(product, { variants: [{ id, nameAr: "كبير", nameEn: "Large", price: "70", isAvailable: true }] }));
    const [item] = await items("?action=PRICE_CHANGED");
    assert.deepEqual(field(item, "price"), { field: "price", item: { nameAr: "كبير", nameEn: "Large" }, from: "60.00", to: "70.00" });
});

test("a save that changes nothing, and a refused one, leave nothing", async () => {
    const product = await kofta();
    const saved = await done(edit(product, { nameAr: "كفتة" }));
    assert.equal((await edit(product, { basePrice: "120" })).status, 409);
    assert.equal((await edit(saved, { basePrice: "-1" })).status, 400);
    assert.deepEqual(await items(), []);
});

test("two edits from the same copy: one is saved, once in the history", async () => {
    const product = await kofta();
    const answers = await Promise.all(["110", "130"].map((basePrice) => edit(product, { basePrice })));
    assert.deepEqual(answers.map(({ status }) => status).sort(), [200, 409]);
    const { basePrice } = answers.find(({ status }) => status === 200).data.data;
    const found = await items();
    assert.equal(found.length, 1);
    assert.equal(field(found[0], "price").to, basePrice);
});

test("the change and its history are saved together or not at all", async (t) => {
    t.mock.method(console, "error", () => {});
    const product = await kofta();
    const sent = (data) => adminCategories("POST", "", { headers: owner.cookie, body: data });
    await prisma.$executeRaw`
        CREATE FUNCTION fail_audit() RETURNS trigger LANGUAGE plpgsql AS $f$ BEGIN RAISE EXCEPTION 'private detail'; END $f$`;
    await prisma.$executeRaw`CREATE TRIGGER fail_audit BEFORE INSERT ON "AuditEvent" FOR EACH ROW EXECUTE FUNCTION fail_audit()`;
    try {
        for (const request of [edit(product, { basePrice: "120" }), sent({ nameAr: "جديد" })]) {
            const { status, data } = await request;
            assert.deepEqual([status, data], [500, { error: "Something went wrong" }]);
        }
    } finally {
        await prisma.$executeRaw`DROP TRIGGER fail_audit ON "AuditEvent"`;
        await prisma.$executeRaw`DROP FUNCTION fail_audit()`;
    }
    assert.deepEqual(await open(product.id), product);
    assert.equal(await prisma.category.count(), 1);
    // The same request again works, and is there once
    await done(edit(product, { basePrice: "120" }));
    assert.equal((await items()).length, 1);
});

test("adding, publishing, confirming and archiving are each one event", async () => {
    const headers = menuManager.cookie;
    let product = await done(adminProducts("POST", "", { headers, body: { nameAr: "كبدة", categoryId: category.id, kind: "FIXED", basePrice: "50" } }), 201);
    for (const action of ["verify-price", "publish", "archive"]) {
        product = await done(productAction(action, product.id, { headers, body: { updatedAt: product.updatedAt } }));
    }
    assert.deepEqual((await items()).map(({ action }) => action), ["ARCHIVED", "PUBLISHED", "PRICE_CONFIRMED", "CREATED"]);
    // The first price isn't a change of price
    assert.deepEqual(await items("?action=PRICE_CHANGED"), []);
});

test("categories: a rename, the switch once, and a new order", async () => {
    const headers = manager.cookie;
    const other = await addCategory("sides", "الإضافات", null, { displayOrder: 2 });
    const updatedAt = category.updatedAt.toISOString();
    const renamed = await done(adminCategories("PATCH", `?id=${category.id}`, { headers, body: { nameAr: "الرئيسي", updatedAt } }));
    const off = { headers, body: { isActive: false, updatedAt: renamed.updatedAt } };
    // The second one is the same request again
    for (const request of [off, off]) await done(categoryStatus(category.id, request));
    const [ids, expectedIds] = [[other.id, category.id], [category.id, other.id]];
    await done(adminCategories("PUT", "", { headers, body: { ids, expectedIds } }));

    const found = await items("?entity=CATEGORY");
    assert.deepEqual(found.map(({ action }) => action), ["REORDERED", "UPDATED", "UPDATED"]);
    assert.deepEqual(found[1].changes, [{ field: "isActive", from: true, to: false }]);
    assert.deepEqual(found[2].changes, [{ field: "name", from: "الأساسي", to: "الرئيسي" }]);
});

// ---------- Private details ----------

test("settings keep prices, but not the phone, the email or the address", async () => {
    const settings = await prisma.restaurantSettings.create({ data: { id: "restaurant", nameAr: "البيضا", phoneNumber: "01011111111" } });
    const body = { expectedVersion: settings.updatedAt.toISOString(), minimumOrderAmount: "80", phoneNumber: "01022222222", contactEmail: "private@example.com" };
    await done(send(settingsRoute, "PATCH", "/admin/settings", { headers: manager.cookie, body }));
    const [item] = await items("?entity=SETTINGS");
    assert.deepEqual(field(item, "minimumOrderAmount"), { field: "minimumOrderAmount", from: "0.00", to: "80.00" });
    assert.deepEqual(field(item, "phoneNumber"), { field: "phoneNumber", from: null, to: null });
    assert.deepEqual(field(item, "contactEmail"), { field: "contactEmail", from: null, to: null });
    const saved = JSON.stringify(await prisma.auditEvent.findMany());
    for (const secret of ["01011111111", "01022222222", "private@example.com"]) assert.ok(!saved.includes(secret), secret);
});

test("customers and drivers are only a number, without the reason or the details", async () => {
    const headers = manager.cookie;
    const driver = await signUp({ role: "driver", name: "Hidden Driver", phoneNumber: "01088888888" });
    await prisma.driverProfile.create({ data: { userId: driver.id } });
    const row = (id) => prisma.user.findUnique({ where: { id } });
    const version = async (id) => (await row(id)).updatedAt.toISOString();

    const suspended = await signUp({ name: "Private Person", phoneNumber: "01099999999" });
    const params = { customerId: suspended.id };
    const { name, phoneNumber } = await row(suspended.id);
    await done(send(customerRoute, "PATCH", "/admin/customers/x", { headers, params, body: { name: "Other Secret", phoneNumber: "01077777777", expected: { name, phoneNumber } } }));
    const expected = { version: await version(suspended.id), status: "ACTIVE", isSuspended: false };
    await done(send(suspendCustomerRoute, "POST", "/admin/customers/x/suspend", { headers, params, body: { reason: "Private reason", expected } }));
    for (const session of [suspended.cookie, suspended.bearer]) assert.equal((await get("", session)).status, 401);
    await done(send(driverRoute, "PATCH", "/admin/drivers/x", {
        headers, params: { driverId: driver.id }, body: { name: "Changed Driver", expected: { version: await version(driver.id) } },
    }));

    const found = await items();
    assert.deepEqual(found.map(({ action, entity }) => [entity, action]), [["DRIVER", "UPDATED"], ["CUSTOMER", "SUSPENDED"], ["CUSTOMER", "UPDATED"]]);
    assert.match(found[0].entityName, /^DRV-\d+$/);
    assert.match(found[1].entityName, /^CUS-\d+$/);
    assert.deepEqual(found[1].changes, [{ field: "account", from: "ACTIVE", to: "SUSPENDED" }]);
    const saved = JSON.stringify(await prisma.auditEvent.findMany());
    for (const secret of ["Private", "Secret", "Hidden", "Changed Driver", "01099999999", "01077777777", "01088888888", "@example.com"]) assert.ok(!saved.includes(secret), secret);
});

test("only an admin's turn of the driver's switch is kept", async () => {
    const driver = await signUp({ role: "driver" });
    await prisma.driverProfile.create({ data: { userId: driver.id, isAvailable: false } });
    const body = async (isAvailable) => {
        const { updatedAt } = await prisma.driverProfile.findUnique({ where: { userId: driver.id } });
        return { isAvailable, expected: { availabilityVersion: updatedAt.toISOString() } };
    };
    const own = await send(ownSwitchRoute, "PATCH", "/driver/availability", { headers: driver.cookie, body: await body(true) });
    assert.equal(own.status, 200);
    assert.deepEqual(await items(), []);
    await done(send(switchRoute, "PATCH", "/admin/drivers/x/availability", { headers: manager.cookie, params: { driverId: driver.id }, body: await body(false) }));
    assert.deepEqual((await items())[0].changes, [{ field: "isAvailable", from: true, to: false }]);
});

test("whatever is in the column, only known fields get out", async () => {
    await addEvent("2026-06-10T10:00:00Z", {
        changes: [{ field: "password", from: "a", to: "b" }, { field: "phoneNumber", from: "010", to: "011" }, "text", { field: "price", from: "1.00", to: "2.00", token: "x" }],
    });
    assert.deepEqual((await items())[0].changes, [
        { field: "phoneNumber", from: null, to: null },
        { field: "price", from: "1.00", to: "2.00" },
    ]);
});

// ---------- Staff, and accounts that go ----------

test("a new role is in the history, with the role its owner had then", async () => {
    const member = await signUp({ role: "cashier", name: "Mona" });
    const { updatedAt } = await prisma.user.findUnique({ where: { id: member.id } });
    await done(send(staffRoute, "PATCH", "/admin/staff/x", {
        headers: owner.cookie, params: { staffId: member.id }, body: { role: "accountant", expected: { version: updatedAt.toISOString() } },
    }));
    const [item] = await items("?entity=STAFF");
    assert.deepEqual([item.action, item.entityName, item.actor], ["UPDATED", "Mona", { name: "Maryam", role: "admin" }]);
    assert.deepEqual(item.changes, [{ field: "role", from: "cashier", to: "accountant" }]);
});

test("a deleted account keeps its name where it was saved, and is never called automatic", async () => {
    const gone = await signUp({ role: "manager", name: "Gone" });
    const product = await kofta();
    await done(edit(product, { basePrice: "120" }, gone.cookie));
    await prisma.comboEvent.create({ data: { comboId: product.id, action: "KEPT_OFF", actorId: gone.id, components: [] } });
    await prisma.user.delete({ where: { id: gone.id } });
    const [combo, edited] = await items();
    assert.deepEqual([combo.action, combo.actor, combo.isAutomatic], ["COMBO_KEPT_OFF", null, false]);
    assert.deepEqual([edited.actor, edited.isAutomatic], [{ name: "Gone", role: "manager" }, false]);
});

// ---------- Orders and combos ----------

test("order events are read from their own table, without the customer's own", async () => {
    const order = await addOrder(customer.id, {
        events: { create: { action: "CREATED", toStatus: "PENDING", actorId: customer.id } },
    });
    await done(orderAction("accept", order.id, { headers: manager.cookie }));
    const [item, ...more] = await items();
    assert.deepEqual(more, []);
    assert.deepEqual([item.action, item.entity, item.entityId, item.entityName], ["ORDER_ACCEPTED", "ORDER", order.id, `#${order.number}`]);
    assert.deepEqual([item.actor, item.changes], [{ name: "Omar", role: null }, [{ field: "orderStatus", from: "PENDING", to: "IN_PROGRESS" }]]);
    assert.equal(await prisma.auditEvent.count(), 0);
});

test("a driver changed on the way isn't the same as another try after a failure", async () => {
    const order = await addOrder(customer.id);
    const status = "OUT_FOR_DELIVERY";
    for (const [fromStatus, second] of [[status, 1], ["FAILED_DELIVERY", 2]]) {
        await prisma.orderEvent.create({ data: { orderId: order.id, action: "REASSIGNED", fromStatus, toStatus: status, createdAt: new Date(2026, 5, 1, 0, 0, second) } });
    }
    assert.deepEqual((await items()).map(({ action, changes }) => [action, changes.length]), [["ORDER_REASSIGNED", 1], ["ORDER_DRIVER_CHANGED", 0]]);
    for (const action of ["ORDER_REASSIGNED", "ORDER_DRIVER_CHANGED"]) {
        assert.deepEqual((await items(`?action=${action}`)).map((item) => item.action), [action]);
    }
});

test("a driver who delivered is only a number", async () => {
    const driver = await signUp({ role: "driver", name: "Hidden Driver" });
    const { number } = await prisma.driverProfile.create({ data: { userId: driver.id } });
    const order = await addOrder(customer.id);
    await prisma.orderEvent.create({ data: { orderId: order.id, action: "DELIVERED", toStatus: "DELIVERED", actorId: driver.id } });
    assert.equal((await items())[0].actor.name, `DRV-${String(number).padStart(3, "0")}`);
});

test("a combo that stopped by itself is automatic, and says what is missing", async () => {
    const combo = await kofta();
    const components = [{ productId: "p", variantId: "v", nameAr: "برجر", nameEn: null, variantNameAr: "كبير", variantNameEn: null }];
    await prisma.comboEvent.create({ data: { comboId: combo.id, action: "STOPPED", components } });
    const [item] = await items("?entity=COMBO");
    assert.deepEqual([item.action, item.actor, item.isAutomatic, item.entityName], ["COMBO_STOPPED", null, true, "كفتة"]);
    assert.deepEqual(item.changes, [{ field: "missingItems", from: null, to: "برجر (كبير)" }]);
});

// ---------- Filters and pages ----------

test("a price is found also when something else changed with it", async () => {
    const product = await kofta();
    const saved = await done(edit(product, { nameEn: "Grilled kofta" }));
    await done(edit(saved, { basePrice: "120", nameAr: "كفتة مشوية", discountPercent: 10 }));
    const query = `staffId=${menuManager.id}`;
    for (const action of ["PRICE_CHANGED", "DISCOUNT_CHANGED"]) {
        const found = await items(`?action=${action}&${query}`);
        assert.equal(found.length, 1, action);
        assert.ok(field(found[0], "price") && field(found[0], "name"));
    }
    assert.equal((await items(`?${query}`)).length, 2);
    assert.deepEqual(await items(`?staffId=${owner.id}`), []);
    assert.deepEqual(await items("?entity=ORDER&action=PRICE_CHANGED"), []);
});

test("days start at midnight in Cairo, also when the clock changes", async () => {
    const days = [
        // Two hours from UTC in winter, three in summer. On 24 April 2026 the day starts in one and ends in the other
        ["2026-01-10", "2026-01-09T22:00:00.000Z", "2026-01-10T21:59:59.999Z"],
        ["2026-06-10", "2026-06-09T21:00:00.000Z", "2026-06-10T20:59:59.999Z"],
        ["2026-04-24", "2026-04-23T22:00:00.000Z", "2026-04-24T20:59:59.999Z"],
    ];
    for (const [day, first, last] of days) {
        await prisma.auditEvent.deleteMany();
        const inside = [first, last];
        for (const time of [Date.parse(first) - 1, first, last, Date.parse(last) + 1]) await addEvent(time);
        const found = await items(`?from=${day}&to=${day}`);
        assert.deepEqual(found.map(({ createdAt }) => createdAt), inside.reverse(), day);
    }
});

test("older pages bring everything once, also with the same time and a new event in between", async () => {
    const time = "2026-06-10T10:00:00.000Z";
    const order = await addOrder(customer.id);
    await prisma.auditEvent.createMany({
        data: Array.from({ length: 50 }, () => ({ actorName: "Maryam", actorRole: "admin", action: "UPDATED", entity: "PRODUCT", createdAt: new Date(time) })),
    });
    await prisma.orderEvent.createMany({
        data: Array.from({ length: 15 }, () => ({ orderId: order.id, action: "ACCEPTED", toStatus: "IN_PROGRESS", createdAt: new Date(time) })),
    });
    const first = await list();
    await addEvent("2026-06-11T10:00:00Z");
    const second = await list(`?cursor=${encodeURIComponent(first.nextCursor)}`);
    const third = await list(`?cursor=${encodeURIComponent(second.nextCursor)}`);
    assert.deepEqual([first, second, third].map((page) => page.items.length), [30, 30, 5]);
    assert.equal(third.nextCursor, null);
    assert.equal(new Set([first, second, third].flatMap((page) => page.items.map(({ id }) => id))).size, 65);
});

test("a bad filter is refused, and nothing private is in the answer", async () => {
    for (const query of [
        "?action=DELETED", "?entity=PASSWORD", "?from=2026-02-30", "?from=2026-06-10&to=2026-06-09", "?staffId=", "?page=2",
        "?cursor=abc", "?cursor=2026-13-40T10:00:00.000Z_audit:1", "?cursor=2026-06-10T10:00:00.000Z_user:1", "?from=2026-06-10&from=2026-06-11",
    ]) {
        const { status, data, headers } = await get(query);
        assert.deepEqual([status, data], [400, { error: "Invalid data" }], query);
        assert.equal(headers.get("cache-control"), "private, no-store");
    }
});

// ---------- Access ----------

test("only the owner reads it, and nobody can write or delete it", async () => {
    await addEvent("2026-06-10T10:00:00Z");
    for (const headers of [owner.cookie, owner.bearer]) assert.equal((await get("", headers)).data.data.items.length, 1);
    assert.equal((await get("", {})).status, 401);
    const others = [manager, menuManager, customer, await signUp({ role: "cashier" }), await signUp({ role: "accountant" }), await signUp({ role: "driver" })];
    for (const { cookie, bearer } of others) {
        for (const headers of [cookie, bearer]) assert.equal((await get("", headers)).status, 403);
    }
    assert.deepEqual(["POST", "PUT", "PATCH", "DELETE"].filter((method) => route[method]), []);
});
