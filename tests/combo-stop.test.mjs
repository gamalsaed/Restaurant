import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { NextRequest } from "next/server.js";
import { addCategory, addProduct } from "./fixtures.mjs";
import {
    addNotification, addOrder, adminProduct, adminProducts, categoryStatus, prisma, productAction, publishNewProduct, signUp,
} from "./helpers.mjs";
import { load, requestHeaders, stop } from "./setup.mjs";

const route = await load("app/api/admin/notifications/route.ts");
const { getMenu } = await load("app/[locale]/(customer)/products/_services/product.service.ts");
const { getCheckoutProducts } = await load("shared/_services/checkout-catalog.service.ts");
const { priceCheckout } = await load("shared/_utils/checkout-pricing.utils.ts");

let admin;
let other;
let categories;
let main;
let burger;
let combo;
before(async () => {
    [admin, other] = [await signUp({ role: "admin" }), await signUp({ role: "admin" })];
    // None of these should ever get a combo alert
    await signUp();
    await signUp({ role: "driver" });
    await signUp({ role: "admin", banned: true });
    await signUp({ role: "admin", archivedAt: new Date() });
});
beforeEach(async () => {
    globalThis.revalidatedTags = [];
    await prisma.notification.deleteMany();
    await prisma.comboEvent.deleteMany();
    await prisma.comboItem.deleteMany();
    await prisma.productVariant.deleteMany();
    await prisma.product.deleteMany();
    await prisma.category.deleteMany();
    categories = {
        mains: await addCategory("mains", "الأساسي", "Mains"),
        breads: await addCategory("breads", "العيش", "Breads"),
        combos: await addCategory("combos", "كومبو", "Combos"),
    };
    main = await addProduct(categories.mains, { slug: "main", nameAr: "رز", nameEn: "Rice", basePrice: 60 });
    burger = await addProduct(categories.breads, {
        slug: "burger", nameAr: "برجر", nameEn: "Burger", variants: { a: { nameAr: "وسط", nameEn: "Medium", price: 40 }, b: { nameAr: "كبير", price: 60 } },
    });
    combo = await makeCombo("combo", [line(main, 2), line(burger, burger.a)]);
});
after(() => stop(prisma));

const line = (product, second = 1) =>
    typeof second === "string" ? { productId: product.id, variantId: second, quantity: 1 } : { productId: product.id, quantity: second };
const done = async (request, status = 200) => {
    const result = await request;
    assert.equal(result.status, status, JSON.stringify(result.data));
    return result.data.data;
};
const refused = async (request, code, status = 409) => {
    const { status: got, data } = await request;
    assert.deepEqual([got, data.code], [status, code]);
};
const makeCombo = (nameEn, comboItems, data) =>
    done(publishNewProduct({
        headers: admin.bearer,
        body: { nameAr: nameEn, nameEn, categoryId: categories.combos.id, kind: "COMBO", basePrice: "130", confirmedPrice: "130", isAvailable: true, comboItems, ...data },
    }), 201);
const open = async ({ id }) => (await adminProduct("GET", id, { headers: admin.bearer })).data.data;
const edit = async (product, changes) => {
    const { updatedAt } = await open(product);
    return adminProduct("PATCH", product.id, { headers: admin.bearer, body: { ...changes, updatedAt } });
};
const turn = (product, isAvailable) => edit(product, { isAvailable });
const turnChoice = async (id, isAvailable) => {
    const { variants } = await open(burger);
    return edit(burger, { variants: variants.map((row) => ({ id: row.id, nameAr: row.nameAr, isAvailable: row.id === id ? isAvailable : row.isAvailable })) });
};
// Straight in the database, without the app. The next change to its product records it. switchCategory is the app's way
const turnCategory = async (category, isActive, product) => {
    await prisma.category.update({ where: { id: category.id }, data: { isActive } });
    return product && edit(product, { nameEn: "Same" });
};
const switchCategory = async ({ id }, isActive) => {
    const { updatedAt } = await prisma.category.findUnique({ where: { id } });
    return done(categoryStatus(id, { headers: admin.bearer, body: { isActive, updatedAt: updatedAt.toISOString() } }));
};
const decide = (decision, eventId, headers = admin.bearer, id = combo.id) =>
    productAction("combo-stop", id, { headers, body: { eventId, decision } });
// From the database, so checking never loads the combo through the app
const state = async (id = combo.id) => (await prisma.product.findUnique({ where: { id } })).comboStop;
const events = async (comboId = combo.id) =>
    (await prisma.comboEvent.findMany({ where: { comboId }, orderBy: { id: "asc" } })).map(({ action }) => action);
const lastEvent = async (comboId = combo.id) => (await prisma.comboEvent.findFirst({ where: { comboId }, orderBy: { id: "desc" } })).id;
const { getReorderItems } = await load("shared/_utils/reorder.utils.ts");
const isSold = async (slug = "combo") => {
    const onMenu = (await getMenu()).products.some((product) => product.slug === slug);
    const [product] = await getCheckoutProducts([slug]);
    assert.equal(product.isAvailable && product.categoryNameAr !== null, onMenu);
    return onMenu;
};
async function feed(user, query = "?include=combos", method = "GET") {
    const request = new NextRequest(`http://localhost:3000/api/admin/notifications${query}`, { method, headers: user.cookie });
    const response = await requestHeaders.run(request.headers, () => route[method](request));
    return { status: response.status, data: await response.json() };
}
const listed = async (query = "") => (await adminProducts("GET", query, { headers: admin.bearer })).data;
// Which side of the list's filter the combo is on. It has to be exactly one
const side = async (id = combo.id) => {
    const found = [];
    for (const availability of ["available", "unavailable"]) {
        const { data, pagination } = await listed(`?availability=${availability}&limit=100`);
        assert.equal(pagination.total, data.length);
        if (data.some((product) => product.id === id)) found.push(availability);
    }
    assert.equal(found.length, 1, found.join());
    return found[0];
};
const itemNames = (items) => items.map(({ nameEn, variantNameAr, variantNameEn }) => [nameEn, variantNameEn ?? variantNameAr]);
// What each alert of the combo says came back, the newest first
const recoveries = async (comboId = combo.id) =>
    (await feed(admin)).data.notifications
        .filter((alert) => alert.comboId === comboId)
        .map(({ type, recovery }) => [type, recovery ? [recovery.isBack, itemNames(recovery.items)] : null]);
const types = async (user) => (await feed(user)).data.notifications.map(({ type }) => type);

test("an outage and a recovery with nobody looking in between: it waits for an admin", async () => {
    const { updatedAt } = await open(combo);
    await done(turn(main, false));
    await done(turn(main, true));
    assert.deepEqual([await events(), await state()], [["STOPPED", "READY"], "READY"]);
    assert.equal(await isSold(), false);
    // A form that is open on the combo can still be saved, and saving doesn't start it
    const saved = await done(adminProduct("PATCH", combo.id, { headers: admin.bearer, body: { updatedAt, nameAr: "جديد", isAvailable: true } }));
    assert.deepEqual([saved.comboStop, saved.isAvailable, await isSold()], ["READY", true, false]);

    globalThis.revalidatedTags = [];
    const back = await done(decide("REACTIVATE", await lastEvent()));
    assert.deepEqual([back.comboStop, back.comboEvent.action, await isSold()], [null, "REACTIVATED", true]);
    assert.deepEqual(globalThis.revalidatedTags, [["categories", { expire: 0 }]]);
    assert.equal((await prisma.comboEvent.findFirst({ where: { action: "REACTIVATED" } })).actorId, admin.id);
});

test("everything that takes an item away stops the combo", async () => {
    const outages = {
        "the product": [() => turn(main, false), () => turn(main, true), "UNAVAILABLE"],
        "its choice": [() => turnChoice(burger.a, false), () => turnChoice(burger.a, true), "CHOICE_UNAVAILABLE"],
        "the category": [() => turnCategory(categories.breads, false, burger), () => turnCategory(categories.breads, true, burger), "CATEGORY_OFF"],
        "a new price nobody confirmed": [
            () => edit(main, { basePrice: "70" }),
            async () => productAction("verify-price", main.id, { headers: admin.bearer, body: { updatedAt: (await open(main)).updatedAt } }),
            "NO_PRICE",
        ],
    };
    for (const [name, [breakIt, fixIt, reason]] of Object.entries(outages)) {
        await done(breakIt());
        assert.equal(await state(), "BLOCKED", name);
        assert.equal((await prisma.comboEvent.findUnique({ where: { id: await lastEvent() } })).components[0].reason, reason);
        assert.equal(await isSold(), false, name);
        await refused(decide("REACTIVATE", await lastEvent()), "COMBO_COMPONENT_UNAVAILABLE");
        await done(fixIt());
        assert.equal(await state(), "READY", name);
        await done(decide("REACTIVATE", await lastEvent()));
        assert.equal(await isSold(), true, name);
    }
    // These have nothing to do with it
    await done(turnChoice(burger.b, false));
    await done(edit(main, { discountPercent: 10, nameAr: "رز بسمتي" }));
    await turnCategory(categories.combos, false);
    await turnCategory(categories.combos, true);
    assert.equal(await state(), null);
});

test("turning a category off stops its combos once each, and turning it on only asks", async () => {
    const both = await makeCombo("both", [line(burger, burger.a), line(burger, burger.b)]);
    const unrelated = await makeCombo("unrelated", [line(main, 2)]);
    const off = await makeCombo("off", [line(burger, burger.a), line(main)], { isAvailable: false });
    await switchCategory(categories.breads, false);
    assert.deepEqual([await state(), await state(both.id), await isSold(), await isSold("both")], ["BLOCKED", "BLOCKED", false, false]);
    // Two items of it are missing, and that is still one alert
    assert.deepEqual([await events(), await events(both.id)], [["STOPPED"], ["STOPPED"]]);
    assert.equal((await prisma.comboEvent.findUnique({ where: { id: await lastEvent(both.id) } })).components.length, 2);
    for (const user of [admin, other]) assert.deepEqual(await types(user), ["COMBO_STOPPED", "COMBO_STOPPED"]);
    assert.equal(await prisma.notification.count(), 4);
    for (const { id } of [unrelated, off]) assert.deepEqual([await state(id), await events(id)], [null, []]);

    // The same request again
    await switchCategory(categories.breads, false);
    assert.equal(await prisma.comboEvent.count(), 2);

    await switchCategory(categories.breads, true);
    assert.deepEqual([await state(), await events(), await isSold()], ["READY", ["STOPPED", "READY"], false]);
    assert.deepEqual([await state(both.id), await events(both.id)], ["READY", ["STOPPED", "READY"]]);
    await done(decide("REACTIVATE", await lastEvent()));
    assert.deepEqual([await isSold(), await isSold("both")], [true, false]);
});

test("a category that is back doesn't bring back an item that is off for its own reason", async () => {
    await switchCategory(categories.breads, false);
    await done(turnChoice(burger.a, false));
    await switchCategory(categories.breads, true);
    assert.deepEqual([await state(), await events()], ["BLOCKED", ["STOPPED"]]);
    await done(turnChoice(burger.a, true));
    assert.deepEqual([await state(), await events()], ["READY", ["STOPPED", "READY"]]);
});

test("a combo with items from two categories comes back in steps", async () => {
    await switchCategory(categories.breads, false);
    await switchCategory(categories.mains, false);
    await switchCategory(categories.breads, true);
    assert.equal(await state(), "BLOCKED");
    await switchCategory(categories.mains, true);
    assert.deepEqual([await state(), await events()], ["READY", ["STOPPED", "STOPPED", "PARTLY_RECOVERED", "READY"]]);
});

test("a combo that is kept off stays off when a category goes and comes back", async () => {
    await done(turn(main, false));
    await done(turn(main, true));
    await done(decide("KEEP_OFF", await lastEvent()));
    await switchCategory(categories.breads, false);
    await switchCategory(categories.breads, true);
    assert.deepEqual([await state(), await events()], ["KEPT_OFF", ["STOPPED", "READY", "KEPT_OFF"]]);
});

test("the combos category hides its combos, and that is not a missing item", async () => {
    await switchCategory(categories.combos, false);
    assert.deepEqual([await state(), await events(), await isSold(), await side()], [null, [], false, "unavailable"]);
    const products = await getCheckoutProducts(["combo"]);
    const [hidden] = products;
    assert.equal(hidden.isAvailable, true);
    assert.equal(hidden.categoryNameAr, null);
    const cart = [{ productSlug: "combo", variantId: null, weightGrams: null, extraSlugs: [], customerNotes: null, quantity: 1 }];
    assert.throws(() => priceCheckout(cart, products, 0, Date.now()), { code: "PRODUCT_UNAVAILABLE" });
    const previous = {
        productId: hidden.productId, productNameAr: hidden.nameAr, productNameEn: hidden.nameEn,
        variantId: null, variantNameAr: null, weightGrams: null, customerNotes: null, quantity: 1, extras: [],
    };
    assert.deepEqual(getReorderItems([previous], products, Date.now()), {
        items: [], unavailable: [{ nameAr: hidden.nameAr, nameEn: hidden.nameEn }],
    });
    // Ready and started again meanwhile, but its own category is still off
    await done(turn(main, false));
    await done(turn(main, true));
    await done(decide("REACTIVATE", await lastEvent()));
    assert.deepEqual([await state(), await isSold(), await side()], [null, false, "unavailable"]);
    await switchCategory(categories.combos, true);
    assert.deepEqual([await isSold(), await side()], [true, "available"]);
});

test("a category that was turned off in the database is noticed before it is turned on", async () => {
    await turnCategory(categories.breads, false);
    assert.equal(await state(), null);
    await switchCategory(categories.breads, true);
    assert.deepEqual([await state(), await events(), await isSold()], ["READY", ["STOPPED", "READY"], false]);
});

test("a refused change of a category records nothing", async () => {
    const old = { isActive: false, updatedAt: "2020-01-01T00:00:00.000Z" };
    await refused(categoryStatus(categories.breads.id, { headers: admin.bearer, body: old }), "CATEGORY_CHANGED");
    assert.deepEqual([await state(), await events(), await prisma.notification.count()], [null, [], 0]);
    assert.equal((await prisma.category.findUnique({ where: { id: categories.breads.id } })).isActive, true);
});

test("two items missing: one back is only news, both back is a question", async () => {
    await done(turn(main, false));
    await done(turnChoice(burger.a, false));
    await done(turn(main, true));
    assert.equal(await state(), "BLOCKED");
    await refused(decide("KEEP_OFF", await lastEvent()), "COMBO_STATE_CHANGED");
    await done(turnChoice(burger.a, true));
    assert.deepEqual(await events(), ["STOPPED", "STOPPED", "PARTLY_RECOVERED", "READY"]);
    const { notifications, unreadCount } = (await feed(admin)).data;
    assert.equal(unreadCount, 4);
    assert.deepEqual(notifications.map(({ type, isCurrent, components }) => [type, isCurrent, components.map(({ nameEn, variantNameEn }) => [nameEn, variantNameEn])]), [
        ["COMBO_READY", true, []],
        ["COMBO_PARTLY_RECOVERED", false, [["Burger", "Medium"]]],
        ["COMBO_STOPPED", false, [["Rice", null], ["Burger", "Medium"]]],
        ["COMBO_STOPPED", false, [["Rice", null]]],
    ]);
});

test("kept off stays off, without more alerts, until an admin starts it from its page", async () => {
    await done(turn(main, false));
    await done(turn(main, true));
    const kept = await done(decide("KEEP_OFF", await lastEvent()));
    assert.deepEqual([kept.comboStop, await isSold()], ["KEPT_OFF", false]);
    await done(turn(main, false));
    await refused(decide("REACTIVATE", kept.comboEvent.id), "COMBO_COMPONENT_UNAVAILABLE");
    await done(turn(main, true));
    assert.deepEqual([await state(), await events()], ["KEPT_OFF", ["STOPPED", "READY", "KEPT_OFF"]]);
    assert.equal((await feed(admin)).data.notifications.length, 2);
    await done(decide("REACTIVATE", kept.comboEvent.id));
    assert.equal(await isSold(), true);
});

test("an old question can't be answered after a new outage", async () => {
    await done(turn(main, false));
    await done(turn(main, true));
    const old = await lastEvent();
    await done(turn(main, false));
    await done(turn(main, true));
    for (const decision of ["REACTIVATE", "KEEP_OFF"]) await refused(decide(decision, old), "COMBO_STATE_CHANGED");
    assert.equal(await state(), "READY");
    await done(decide("REACTIVATE", await lastEvent()));
});

test("two admins answer at once: the same answer counts once, a different one is told", async () => {
    await done(turn(main, false));
    await done(turn(main, true));
    let eventId = await lastEvent();
    const same = await Promise.all([admin.bearer, other.cookie, admin.bearer].map((headers) => decide("REACTIVATE", eventId, headers)));
    assert.deepEqual(same.map(({ status }) => status), [200, 200, 200]);
    assert.deepEqual(await events(), ["STOPPED", "READY", "REACTIVATED"]);
    await refused(decide("KEEP_OFF", eventId, other.bearer), "COMBO_STATE_CHANGED");

    await done(turn(main, false));
    await done(turn(main, true));
    eventId = await lastEvent();
    const both = await Promise.all([decide("REACTIVATE", eventId), decide("KEEP_OFF", eventId, other.cookie)]);
    assert.deepEqual(both.map(({ status }) => status).sort(), [200, 409]);
    assert.equal((await events()).length, 6);
});

test("a combo the admin turned off is theirs: no stop, no alert, and it can't be turned on broken", async () => {
    await done(turn(combo, false));
    await done(turn(main, false));
    assert.deepEqual([await state(), await events()], [null, []]);
    await refused(turn(combo, true), "COMBO_COMPONENT_UNAVAILABLE");
    await done(turn(main, true));
    assert.deepEqual([await events(), await isSold()], [[], false]);
    await done(turn(combo, true));
    assert.equal(await isSold(), true);

    // Off while it is stopped: the old question is over
    await done(turn(main, false));
    await done(turn(main, true));
    const old = await lastEvent();
    await done(turn(combo, false));
    assert.equal(await state(), null);
    await refused(decide("REACTIVATE", old), "COMBO_STATE_CHANGED");
    assert.equal((await feed(admin)).data.notifications[0].isCurrent, false);
});

test("one product in several combos stops the ones on sale only, each once", async () => {
    const second = await makeCombo("second", [line(main, 3)]);
    const off = await makeCombo("off", [line(main, 3)], { isAvailable: false });
    const unrelated = await makeCombo("unrelated", [line(burger, burger.b), line(burger, burger.a)]);
    const draft = await addProduct(categories.combos, { slug: "draft", nameAr: "مسودة", basePrice: 50, status: "DRAFT" });
    await prisma.comboItem.create({ data: { comboId: draft.id, productId: main.id, quantity: 2 } });
    await done(turn(main, false));
    await done(edit(main, { nameAr: "اسم تاني" }));
    assert.deepEqual([await events(), await events(second.id)], [["STOPPED"], ["STOPPED"]]);
    for (const { id } of [off, unrelated, draft]) assert.deepEqual([await state(id), await events(id)], [null, []]);
    for (const user of [admin, other]) assert.deepEqual(await types(user), ["COMBO_STOPPED", "COMBO_STOPPED"]);
    // Two combos, two admins, and nobody else
    assert.equal(await prisma.notification.count(), 4);
});

test("replacing the missing item makes it ready, not on sale, and other edits still work", async () => {
    await done(turn(main, false));
    const named = await done(edit(combo, { nameAr: "اسم جديد", basePrice: "120" }));
    assert.deepEqual([named.comboStop, named.nameAr], ["BLOCKED", "اسم جديد"]);
    const off = await addProduct(categories.mains, { slug: "off", nameAr: "واقف", basePrice: 10, isAvailable: false });
    await refused(edit(combo, { comboItems: [line(off, 2), line(burger, burger.a)] }), "COMBO_COMPONENT_UNAVAILABLE");
    const saved = await done(edit(combo, { comboItems: [line(burger, burger.a), line(burger, burger.b)] }));
    assert.deepEqual([saved.comboStop, saved.comboEvent.action, await isSold()], ["READY", "READY", false]);
});

test("a combo that was broken before this code is closed at once, and recorded with the next change", async () => {
    await prisma.product.update({ where: { id: main.id }, data: { isAvailable: false } });
    assert.deepEqual([await state(), await isSold()], [null, false]);
    await done(turn(main, true));
    assert.deepEqual([await events(), await isSold()], [["STOPPED", "READY"], false]);
});

test("a change that fails records nothing", async () => {
    const { updatedAt } = await open(main);
    const body = { updatedAt, isAvailable: false, categoryId: "nothing" };
    await refused(adminProduct("PATCH", main.id, { headers: admin.bearer, body }), "CATEGORY_UNAVAILABLE");
    await refused(adminProduct("PATCH", main.id, { headers: admin.bearer, body: { updatedAt: "2020-01-01T00:00:00.000Z", isAvailable: false } }), "PRODUCT_CHANGED");
    assert.deepEqual([await events(), await state(), await prisma.notification.count()], [[], null, 0]);
});

test("a cart from before the stop is refused, and the order can't be placed", async () => {
    await done(turn(main, false));
    const cart = [{ productSlug: "combo", variantId: null, weightGrams: null, extraSlugs: [], customerNotes: null, quantity: 1 }];
    const products = await getCheckoutProducts(["combo"]);
    assert.throws(() => priceCheckout(cart, products, 0, Date.now()), { code: "PRODUCT_UNAVAILABLE" });
});

test("the list's filter follows the stop, and the admin's own switch stays as it was", async () => {
    assert.equal(await side(), "available");
    await done(turn(main, false));
    assert.deepEqual([await state(), await side(), (await open(combo)).isAvailable], ["BLOCKED", "unavailable", true]);
    await done(turn(main, true));
    assert.deepEqual([await state(), await side(), (await open(combo)).isAvailable], ["READY", "unavailable", true]);
    await done(decide("KEEP_OFF", await lastEvent()));
    assert.deepEqual([await state(), await side(), (await open(combo)).isAvailable], ["KEPT_OFF", "unavailable", true]);
    await done(decide("REACTIVATE", await lastEvent()));
    assert.deepEqual([await side(), await isSold()], ["available", true]);

    // Turned off by the admin: its items coming back changes nothing
    await done(turn(combo, false));
    await done(turn(main, false));
    await done(turn(main, true));
    assert.deepEqual([await state(), await side()], [null, "unavailable"]);
    await done(turn(combo, true));
    assert.equal(await side(), "available");
});

test("a combo with a missing item and no recorded stop isn't listed as available, and listing records nothing", async () => {
    const product = (id, data) => () => prisma.product.update({ where: { id }, data });
    const choice = (data) => () => prisma.productVariant.update({ where: { id: burger.a }, data });
    const outages = {
        "product off": [product(main.id, { isAvailable: false }), product(main.id, { isAvailable: true })],
        "not published": [product(main.id, { status: "DRAFT" }), product(main.id, { status: "PUBLISHED" })],
        "price not confirmed": [product(main.id, { priceVerified: false }), product(main.id, { priceVerified: true })],
        "choice off": [choice({ isAvailable: false }), choice({ isAvailable: true })],
        "choice archived": [choice({ archivedAt: new Date() }), choice({ archivedAt: null })],
        "category off": [() => turnCategory(categories.breads, false), () => turnCategory(categories.breads, true)],
    };
    for (const [name, [breakIt, fixIt]] of Object.entries(outages)) {
        await breakIt();
        assert.deepEqual([await side(), await isSold()], ["unavailable", false], name);
        await fixIt();
        assert.deepEqual([await side(), await isSold()], ["available", true], name);
    }
    // Another choice of the same product
    await prisma.productVariant.update({ where: { id: burger.b }, data: { isAvailable: false } });
    assert.equal(await side(), "available");
    assert.deepEqual([await events(), await state(), await prisma.notification.count()], [[], null, 0]);
});

test("drafts and other products are still filtered by their own switch, and archived ones aren't listed", async () => {
    const draft = await addProduct(categories.combos, { slug: "draft", nameAr: "مسودة", basePrice: 50, status: "DRAFT" });
    await prisma.comboItem.create({ data: { comboId: draft.id, productId: main.id, quantity: 2 } });
    const archived = await addProduct(categories.mains, { slug: "archived", nameAr: "مؤرشف", basePrice: 50, status: "ARCHIVED" });
    await prisma.product.update({ where: { id: main.id }, data: { isAvailable: false } });
    assert.deepEqual([await side(draft.id), await side(main.id), await side(burger.id)], ["available", "unavailable", "available"]);
    for (const query of ["", "?availability=available", "?availability=unavailable"]) {
        assert.equal((await listed(query)).data.some(({ id }) => id === archived.id), false);
    }
});

test("the filter is applied before the pages: every product once, with the right total", async () => {
    for (const name of ["extra one", "extra two", "extra three"]) await makeCombo(name, [line(main, 3)]);
    const off = await addProduct(categories.mains, { slug: "off", nameAr: "واقف", basePrice: 10, isAvailable: false });
    // One is broken without a stop, one has a stop, and one is only turned off
    await prisma.productVariant.update({ where: { id: burger.a }, data: { isAvailable: false } });
    const stopped = (await listed("?search=extra+two")).data[0];
    await prisma.product.update({ where: { id: stopped.id }, data: { comboStop: "READY" } });

    const walk = async (query, limit, total) => {
        const ids = [];
        for (let page = 1; page <= Math.ceil(total / limit); page++) {
            const { data, pagination } = await listed(`?limit=${limit}&page=${page}${query}`);
            assert.deepEqual([pagination.total, pagination.totalPages], [total, Math.ceil(total / limit)]);
            assert.equal(data.length, Math.min(limit, total - (page - 1) * limit));
            ids.push(...data.map(({ id }) => id));
        }
        return ids;
    };
    const available = await walk("&availability=available", 2, 4);
    const unavailable = await walk("&availability=unavailable", 2, 3);
    assert.deepEqual([...unavailable].sort(), [combo.id, stopped.id, off.id].sort());
    const all = await walk("", 3, 7);
    assert.equal(new Set(all).size, 7);
    // The same order as the whole list
    assert.deepEqual(available, all.filter((id) => !unavailable.includes(id)));
    assert.deepEqual(unavailable, all.filter((id) => !available.includes(id)));

    const search = `&search=extra&categoryId=${categories.combos.id}`;
    assert.equal((await walk(`${search}&availability=available`, 1, 2)).length, 2);
    assert.deepEqual(await walk(`${search}&availability=unavailable`, 1, 1), [stopped.id]);
});

test("an alert names what came back at that moment, next to what is still missing", async () => {
    await done(turn(main, false));
    await done(turnChoice(burger.a, false));
    // The alerts keep the name from the moment it went missing
    await done(edit(main, { nameEn: "Basmati" }));
    await done(turn(main, true));
    await done(turnChoice(burger.a, true));
    assert.deepEqual(await recoveries(), [
        ["COMBO_READY", [true, [["Burger", "Medium"]]]],
        ["COMBO_PARTLY_RECOVERED", [true, [["Rice", null]]]],
        ["COMBO_STOPPED", null],
        ["COMBO_STOPPED", null],
    ]);
    // What is saved still means "missing then"
    const saved = await prisma.comboEvent.findMany({ orderBy: { id: "asc" } });
    assert.deepEqual(saved.map(({ components }) => components.length), [1, 2, 1, 0]);
});

test("two choices of one product can come back together", async () => {
    const pair = await makeCombo("pair", [line(burger, burger.a), line(burger, burger.b)]);
    await done(turn(burger, false));
    await done(turn(burger, true));
    assert.deepEqual((await recoveries(pair.id))[0], ["COMBO_READY", [true, [["Burger", "Medium"], ["Burger", "كبير"]]]]);
    // The same outage in another combo is a story of its own
    assert.deepEqual((await recoveries())[0], ["COMBO_READY", [true, [["Burger", "Medium"]]]]);
});

test("each outage tells only its own story", async () => {
    await done(turn(main, false));
    await done(turn(main, true));
    await done(decide("REACTIVATE", await lastEvent()));
    await done(turnChoice(burger.a, false));
    await done(turnChoice(burger.a, true));
    assert.deepEqual(await recoveries(), [
        ["COMBO_READY", [true, [["Burger", "Medium"]]]],
        ["COMBO_STOPPED", null],
        ["COMBO_READY", [true, [["Rice", null]]]],
        ["COMBO_STOPPED", null],
    ]);
});

test("an item that was taken out of the combo isn't called back", async () => {
    await done(turn(main, false));
    await done(edit(combo, { comboItems: [line(burger, burger.a), line(burger, burger.b)] }));
    assert.deepEqual(await recoveries(), [["COMBO_READY", [false, [["Rice", null]]]], ["COMBO_STOPPED", null]]);
});

test("once the combo is edited, an older alert only says the item isn't missing", async () => {
    await done(turn(main, false));
    await done(turn(main, true));
    assert.deepEqual((await recoveries())[0], ["COMBO_READY", [true, [["Rice", null]]]]);
    await done(edit(combo, { basePrice: "120" }));
    assert.deepEqual((await recoveries())[0], ["COMBO_READY", [false, [["Rice", null]]]]);
});

test("what came back is known even when the outage is on another page of alerts", async () => {
    await done(turn(main, false));
    const customer = await signUp();
    for (let index = 0; index < 10; index++) {
        const order = await addOrder(customer.id);
        await addNotification(admin.id, order.id, "NEW_ORDER", { event: { create: { orderId: order.id, action: "CREATED", toStatus: "PENDING" } } });
    }
    await done(turn(main, true));
    const first = (await feed(admin)).data;
    assert.equal(first.notifications.length, 10);
    assert.deepEqual([first.notifications[0].type, itemNames(first.notifications[0].recovery.items)], ["COMBO_READY", [["Rice", null]]]);
    assert.equal(first.notifications.some(({ type }) => type === "COMBO_STOPPED"), false);
    // Orders look the same as before
    for (const order of first.notifications.slice(1)) {
        assert.deepEqual(Object.keys(order).sort(), ["id", "isRead", "orderId", "orderNumber", "type"]);
    }
    const second = (await feed(admin, `?include=combos&cursor=${first.nextCursor}`)).data;
    assert.deepEqual(second.notifications.map(({ type }) => type), ["NEW_ORDER", "COMBO_STOPPED"]);
});

test("an old alert with missing details still loads, without made-up names", async () => {
    await done(turn(main, false));
    await done(turn(main, true));
    const [stopped] = await prisma.comboEvent.findMany({ orderBy: { id: "asc" } });
    await prisma.comboEvent.update({ where: { id: stopped.id }, data: { components: [{ productId: main.id }] } });
    assert.deepEqual((await recoveries())[0], ["COMBO_READY", null]);
    await prisma.comboEvent.delete({ where: { id: stopped.id } });
    assert.deepEqual(await recoveries(), [["COMBO_READY", null]]);
});

test("only an active admin decides, with a cookie or a token, and only with a real answer", async () => {
    await done(turn(main, false));
    await done(turn(main, true));
    const eventId = await lastEvent();
    const accounts = [
        [{}, 401], [{ authorization: "Bearer made-up" }, 401], [{ cookie: admin.cookie.cookie }, 403],
        [{ ...admin.cookie, origin: "https://other.example" }, 403], [(await signUp()).bearer, 403],
        [(await signUp({ role: "driver" })).cookie, 403], [(await signUp({ role: "admin", banned: true })).bearer, 403],
        [(await signUp({ role: "admin", archivedAt: new Date() })).cookie, 403],
    ];
    for (const [headers, status] of accounts) assert.equal((await decide("REACTIVATE", eventId, headers)).status, status);
    for (const body of [{}, { eventId }, { decision: "REACTIVATE" }, { eventId, decision: "START" }, { eventId: String(eventId), decision: "REACTIVATE" }, { eventId: -1, decision: "KEEP_OFF" }, { eventId: 2 ** 31, decision: "KEEP_OFF" }, []]) {
        assert.equal((await productAction("combo-stop", combo.id, { headers: admin.bearer, body })).status, 400, JSON.stringify(body));
    }
    assert.equal((await productAction("combo-stop", combo.id, { headers: { ...admin.bearer, "content-type": "application/json" }, text: "{" })).status, 400);
    assert.equal((await decide("REACTIVATE", eventId, admin.bearer, "nothing")).status, 404);
    await refused(decide("REACTIVATE", eventId, admin.bearer, main.id), "COMBO_STATE_CHANGED");
    assert.deepEqual([await state(), await events()], ["READY", ["STOPPED", "READY"]]);
    await done(decide("REACTIVATE", eventId, admin.cookie));
});

test("an app that doesn't know combo alerts gets the same feed and count as before", async () => {
    const order = await addOrder((await signUp()).id);
    await addNotification(admin.id, order.id, "NEW_ORDER", { event: { create: { orderId: order.id, action: "CREATED", toStatus: "PENDING" } } });
    await done(turn(main, false));
    const old = (await feed(admin, "")).data;
    assert.deepEqual([old.unreadCount, old.notifications.map(({ type }) => type)], [1, ["NEW_ORDER"]]);
    const all = (await feed(admin)).data;
    assert.deepEqual([all.unreadCount, all.notifications.length], [2, 2]);
    const alert = all.notifications.find(({ type }) => type === "COMBO_STOPPED");
    assert.deepEqual([alert.comboId, alert.nameAr, alert.isCurrent, alert.isRead], [combo.id, "combo", true, false]);

    // Reading is each admin's own, and it doesn't change the combo
    assert.equal((await feed(other, `?id=${alert.id}`, "PATCH")).status, 404);
    assert.equal((await feed(admin, `?id=${alert.id}`, "PATCH")).status, 200);
    assert.deepEqual([(await feed(admin)).data.unreadCount, (await feed(other)).data.unreadCount, await state()], [1, 1, "BLOCKED"]);
});

test("a notification is about an order or a combo, never both and never neither", async () => {
    await done(turn(main, false));
    const { comboEventId } = await prisma.notification.findFirst();
    const order = await addOrder((await signUp()).id);
    const { eventId } = await addNotification(admin.id, order.id);
    const add = (data) => prisma.notification.create({ data: { recipientId: other.id, type: "COMBO_READY", ...data } });
    await assert.rejects(add({}));
    await assert.rejects(add({ eventId, comboEventId }));
    // The same event never reaches an admin twice
    await assert.rejects(add({ comboEventId }));
});
