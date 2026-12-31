import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { addCategory, addProduct } from "./fixtures.mjs";
import { adminProduct, adminProducts, prisma, productAction, publishNewProduct, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const { getMenu } = await load("app/[locale]/(customer)/products/_services/product.service.ts");
const { applyDiscount, checkDiscount, getCardPrice } = await load("app/[locale]/(customer)/products/_utils/product.utils.ts");
const { getCheckoutProducts } = await load("shared/_services/checkout-catalog.service.ts");
const { priceCheckout } = await load("shared/_utils/checkout-pricing.utils.ts");
const { getCurrentPrice } = await load("shared/_utils/combo.utils.ts");

let admin;
let mains;
let combos;
before(async () => {
    admin = await signUp({ role: "admin" });
});
beforeEach(async () => {
    globalThis.revalidatedTags = [];
    await prisma.product.updateMany({ data: { status: "DRAFT" } });
    await prisma.comboItem.deleteMany();
    await prisma.productExtra.deleteMany();
    await prisma.productVariant.deleteMany();
    await prisma.product.deleteMany();
    await prisma.category.deleteMany();
    mains = await addCategory("mains", "الأساسي", "Mains");
    combos = await addCategory("combos", "كومبو", "Combos", { displayOrder: 1 });
});
after(() => stop(prisma));

const open = async (id) => (await adminProduct("GET", id, { headers: admin.bearer })).data.data;
const edit = ({ id, updatedAt }, changes, headers = admin.bearer) =>
    adminProduct("PATCH", id, { headers, body: { ...changes, updatedAt } });
const publish = ({ id, updatedAt }, product) => productAction("publish", id, { headers: admin.bearer, body: { updatedAt, product } });
const done = async (request, status = 200) => {
    const result = await request;
    assert.equal(result.status, status, JSON.stringify(result.data));
    return result.data.data;
};
const refused = async (request, code, status = 409) => {
    const { status: got, data } = await request;
    assert.deepEqual([got, data.code], [status, code]);
};
const fixed = (slug, basePrice, data) => addProduct(mains, { slug, nameAr: slug, basePrice, ...data });
// What a customer is charged for one line, by the checkout's own code
const charge = async (slug, item = {}) => {
    const line = { productSlug: slug, variantId: null, weightGrams: null, extraSlugs: [], customerNotes: null, quantity: 1, ...item };
    return Number(priceCheckout([line], await getCheckoutProducts([slug]), 0, Date.now()).subtotal);
};
const card = async (slug) => getCardPrice(checkDiscount((await getMenu()).products.find((product) => product.slug === slug), Date.now()));

// ---------- Discounts ----------

test("a discount always starts from the original price: 100, then 90, then 80, then 100 again", async () => {
    let product = await open((await fixed("rice", 100)).id);
    for (const [discountPercent, price] of [[10, 90], [20, 80], [null, 100]]) {
        product = await done(edit(product, { discountPercent }));
        assert.deepEqual([product.discountPercent, product.basePrice, product.priceVerified], [discountPercent, "100.00", true]);
        assert.equal(await charge("rice"), price);
        assert.equal((await card("rice")).price, price);
        assert.equal(getCurrentPrice(product, null, Date.now()), price);
    }
    assert.equal(globalThis.revalidatedTags.length, 3);
});

test("choices keep their own prices, and an extra is never discounted", async () => {
    const extra = await fixed("sauce", 10, { isAddon: true });
    const row = await addProduct(mains, {
        slug: "burger", nameAr: "برجر", variants: { a: { nameAr: "وسط", price: 75 }, b: { nameAr: "كبير", price: 100 } }, extras: [extra],
    });
    const product = await done(edit(await open(row.id), { discountPercent: 10 }));
    assert.deepEqual(product.variants.map(({ price }) => price), ["75.00", "100.00"]);
    assert.equal(await charge("burger", { variantId: row.a }), 68);
    assert.equal(await charge("burger", { variantId: row.b }), 90);
    assert.equal(await charge("burger", { variantId: row.a, extraSlugs: ["sauce"], quantity: 2 }), 156);
});

test("a product by weight is discounted by the kilo", async () => {
    const row = await fixed("meat", 200, { pricingType: "WEIGHT" });
    await done(edit(await open(row.id), { discountPercent: 20 }));
    assert.equal(await charge("meat", { weightGrams: 1000 }), 160);
    assert.equal(await charge("meat", { weightGrams: 500 }), 80);
});

test("only a whole percent from 1 to 99 is taken, and never one that leaves nothing to pay", async () => {
    const product = await open((await fixed("rice", 100)).id);
    for (const discountPercent of [0, 100, -5, 10.5, "10", 1000, true, {}]) {
        assert.equal((await edit(product, { discountPercent })).status, 400, String(discountPercent));
    }
    const cheap = await open((await fixed("gum", 1)).id);
    await refused(edit(cheap, { discountPercent: 60 }), "DISCOUNT_TOO_BIG");
    const saved = await done(edit(cheap, { discountPercent: 50 }));
    assert.equal(applyDiscount(1, 50), 1);
    // The price can't fall under the discount either
    const tea = await done(edit(await open((await fixed("tea", 100)).id), { discountPercent: 90 }));
    await refused(edit(tea, { basePrice: "4" }), "DISCOUNT_TOO_BIG");
    assert.equal((await open(saved.id)).discountPercent, 50);
});

test("the dates stay with a new percent, and go when they are cleared or the discount is", async () => {
    const dates = { discountStartsAt: new Date("2030-01-01"), discountEndsAt: new Date("2030-02-01") };
    const make = async (slug, data) => open((await fixed(slug, 100, { discountPercent: 10, ...dates, ...data })).id);
    const read = ({ discountPercent, discountStartsAt, discountEndsAt }) => [discountPercent, discountStartsAt, discountEndsAt];
    const iso = [dates.discountStartsAt.toISOString(), dates.discountEndsAt.toISOString()];

    let product = await make("later");
    assert.deepEqual(read(product), [10, ...iso]);
    product = await done(edit(product, { nameAr: "اسم" }));
    assert.deepEqual(read(product), [10, ...iso]);
    product = await done(edit(product, { discountPercent: 20 }));
    assert.deepEqual(read(product), [20, ...iso]);
    assert.equal(await charge("later"), 100);
    product = await done(edit(product, { discountPercent: 20, clearDiscountDates: true }));
    assert.deepEqual(read(product), [20, null, null]);
    assert.equal(await charge("later"), 80);

    product = await done(edit(await make("other"), { discountPercent: null }));
    assert.deepEqual(read(product), [null, null, null]);
    // Dates somebody left behind don't hide a new discount
    product = await done(edit(await make("left", { discountPercent: null, discountEndsAt: new Date("2020-01-01") }), { discountPercent: 5 }));
    assert.deepEqual(read(product), [5, null, null]);
});

test("an old 0 or 100 stays until someone changes it, and can be removed", async () => {
    for (const old of [0, 100]) {
        const product = await open((await fixed(`old-${old}`, 100, { discountPercent: old })).id);
        const saved = await done(edit(product, { nameAr: "اسم", basePrice: "90" }));
        assert.equal(saved.discountPercent, old);
        assert.equal((await done(edit(saved, { discountPercent: null }))).discountPercent, null);
    }
});

test("an old copy of the form can't undo a discount that was just added", async () => {
    const product = await open((await fixed("rice", 100)).id);
    await done(edit(product, { discountPercent: 10 }));
    await refused(edit(product, { discountPercent: null, nameAr: "قديم" }), "PRODUCT_CHANGED");
    await refused(edit(product, { discountPercent: 30 }), "PRODUCT_CHANGED");
    const archived = await done(productAction("archive", product.id, { headers: admin.bearer, body: { updatedAt: (await open(product.id)).updatedAt } }));
    await refused(edit(archived, { discountPercent: null }), "PRODUCT_ARCHIVED");
    assert.equal((await prisma.product.findUnique({ where: { id: product.id } })).discountPercent, 10);
});

test("a new product can be saved or published with its discount", async () => {
    const body = { nameAr: "رز", categoryId: mains.id, kind: "FIXED", basePrice: "100", isAvailable: true, discountPercent: 10 };
    const draft = await done(adminProducts("POST", "", { headers: admin.cookie, body }), 201);
    assert.deepEqual([draft.discountPercent, draft.status], [10, "DRAFT"]);
    const live = await done(publishNewProduct({ headers: admin.bearer, body: { ...body, nameEn: "Rice", confirmedPrice: "100" } }), 201);
    assert.equal(await charge(live.slug), 90);
    await refused(adminProducts("POST", "", { headers: admin.bearer, body: { ...body, basePrice: "1", discountPercent: 99 } }), "DISCOUNT_TOO_BIG");
});

// ---------- Combos ----------

const line = (product, quantity = 1, variantId = null) => ({ productId: product.id, variantId, quantity });
const comboBody = (comboItems, data) => ({
    nameAr: "كومبو", nameEn: "Combo", categoryId: combos.id, kind: "COMBO", basePrice: "130", confirmedPrice: "130", isAvailable: true, comboItems, ...data,
});
const addCombo = (body, headers = admin.bearer) => publishNewProduct({ headers, body });

test("two at 60 and one at 30 cost 150, and the combo of them costs 130", async () => {
    const [main, side] = [await fixed("main", 60), await fixed("side", 30)];
    const items = [line(main, 2), line(side)];
    await refused(addCombo(comboBody(items, { comboTotal: 140 })), "COMBO_PRICES_CHANGED");
    const combo = await done(addCombo(comboBody(items, { comboTotal: 150 })), 201);
    assert.deepEqual([combo.kind, combo.pricingType, combo.status, combo.comboStop], ["COMBO", "FIXED", "PUBLISHED", null]);
    assert.deepEqual(combo.comboItems.map(({ nameAr, quantity, problem }) => [nameAr, quantity, problem]), [["main", 2, null], ["side", 1, null]]);
    assert.equal(await charge("combo"), 130);
    assert.equal(await charge("combo", { quantity: 2 }), 260);
    const shown = (await getMenu()).products.find(({ slug }) => slug === "combo");
    assert.deepEqual(shown.comboItems.map(({ quantity, price }) => [quantity, price]), [[2, 60], [1, 30]]);
});

test("the items count at today's price, with their own discount, once", async () => {
    const [main, side] = [await fixed("main", 60, { discountPercent: 50 }), await fixed("side", 30, { discountPercent: 50, discountEndsAt: new Date("2020-01-01") })];
    await done(addCombo(comboBody([line(main, 2), line(side)], { comboTotal: 90, basePrice: "80", confirmedPrice: "80" })), 201);
    assert.equal(await charge("combo"), 80);
});

test("the same item twice becomes one line, and other choices stay apart", async () => {
    const burger = await addProduct(mains, { slug: "burger", nameAr: "برجر", variants: { a: { nameAr: "وسط", price: 40 }, b: { nameAr: "كبير", price: 60 } } });
    const combo = await done(addCombo(comboBody([line(burger, 1, burger.a), line(burger, 1, burger.b), line(burger, 2, burger.a)])), 201);
    assert.deepEqual(combo.comboItems.map(({ variantId, quantity }) => [variantId, quantity]), [[burger.a, 3], [burger.b, 1]]);
});

test("a combo refuses what can't be in one", async () => {
    const [main, kilo] = [await fixed("main", 60), await fixed("kilo", 200, { pricingType: "WEIGHT" })];
    const burger = await addProduct(mains, { slug: "burger", nameAr: "برجر", variants: { a: { nameAr: "وسط", price: 40 }, old: { nameAr: "قديم", price: 40, archivedAt: new Date() }, off: { nameAr: "واقف", price: 40, isAvailable: false } } });
    const combo = await done(addCombo(comboBody([line(main, 2)])), 201);
    const wrong = {
        kilo: line(kilo), combo: line(combo), "no choice": line(burger), "an archived choice": line(burger, 1, burger.old),
        "a choice of another product": line(main, 1, burger.a), missing: { productId: "nothing", quantity: 1 },
        archived: line(await fixed("gone", 10, { status: "ARCHIVED" })),
    };
    const notNow = {
        "a choice that is off": line(burger, 1, burger.off), draft: line(await fixed("draft", 10, { status: "DRAFT" })),
        off: line(await fixed("off", 10, { isAvailable: false })), unconfirmed: line(await fixed("new", 10, { priceVerified: false })),
        "in a hidden category": line(await addProduct(await addCategory("x", "مخفي", null, { isActive: false }), { slug: "hidden", nameAr: "مخفي", basePrice: 10 })),
    };
    const draft = (item) => adminProducts("POST", "", { headers: admin.bearer, body: comboBody([line(main), item]) });
    for (const [name, item] of Object.entries({ ...wrong, ...notNow })) {
        await assert.doesNotReject(refused(addCombo(comboBody([line(main), item])), "COMBO_COMPONENT_UNAVAILABLE"), name);
        const { status } = await draft(item);
        assert.equal(status, name in wrong ? 409 : 201, name);
    }
    for (const quantity of [0, -1, 1.5, 100, "2"]) assert.equal((await draft({ ...line(main), quantity })).status, 400, String(quantity));
    assert.equal((await draft({ ...line(main), quantity: 99 })).status, 400);
    const many = Array.from({ length: 21 }, (_, index) => ({ productId: `p${index}`, quantity: 1 }));
    assert.equal((await addCombo(comboBody(many))).status, 400);
});

test("a draft combo can wait for its items, but publishing needs two units and a price", async () => {
    const main = await fixed("main", 60);
    let combo = await done(adminProducts("POST", "", { headers: admin.bearer, body: { nameAr: "كومبو", categoryId: combos.id, kind: "COMBO", isAvailable: true } }), 201);
    assert.deepEqual([combo.kind, combo.canChangeKind, combo.comboItems], ["COMBO", true, []]);
    await refused(publish(combo, { basePrice: "50", confirmedPrice: "50" }), "COMBO_NOT_READY");
    await refused(publish(combo, { basePrice: "50", confirmedPrice: "50", comboItems: [line(main)] }), "COMBO_NOT_READY");
    await refused(publish(combo, { comboItems: [line(main, 2)] }), "PRODUCT_NOT_READY");
    combo = await done(publish(combo, { basePrice: "50", confirmedPrice: "50", comboItems: [line(main, 2)] }));
    await refused(edit(combo, { comboItems: [] }), "COMBO_NOT_READY");
    // What isn't sent stays
    assert.equal((await done(edit(combo, { nameAr: "جديد" }))).comboItems.length, 1);
});

test("combos and other products keep to their own category and type", async () => {
    const main = await fixed("main", 60);
    await refused(addCombo(comboBody([line(main, 2)], { categoryId: mains.id })), "CATEGORY_UNAVAILABLE");
    await refused(adminProducts("POST", "", { headers: admin.bearer, body: { nameAr: "رز", categoryId: combos.id, kind: "FIXED" } }), "CATEGORY_UNAVAILABLE");
    await refused(edit(await open(main.id), { categoryId: combos.id }), "CATEGORY_UNAVAILABLE");
    await refused(edit(await open(main.id), { comboItems: [line(main, 2)] }), "PRODUCT_KIND_LOCKED");
    const combo = await done(addCombo(comboBody([line(main, 2)])), 201);
    await refused(edit(combo, { categoryId: mains.id }), "CATEGORY_UNAVAILABLE");
    for (const kind of ["WEIGHT", "SANDWICH", "ADDON"]) await refused(edit(combo, { kind }), "PRODUCT_KIND_LOCKED");
    // A page that was open since before combos had a type
    assert.equal((await done(edit(combo, { kind: "FIXED" }))).kind, "COMBO");
    await prisma.category.update({ where: { id: combos.id }, data: { isActive: false } });
    await refused(addCombo(comboBody([line(main, 2)])), "CATEGORY_UNAVAILABLE");
});

test("a combo takes no new discount, an old one can stay or go", async () => {
    const main = await fixed("main", 60);
    await refused(addCombo(comboBody([line(main, 2)], { discountPercent: 10 })), "DISCOUNT_NOT_ALLOWED");
    const old = await addProduct(combos, { slug: "old", nameAr: "قديم", basePrice: 100, discountPercent: 10 });
    let combo = await open(old.id);
    assert.equal(combo.kind, "COMBO");
    await refused(edit(combo, { discountPercent: 20 }), "DISCOUNT_NOT_ALLOWED");
    combo = await done(edit(combo, { nameAr: "اسم", discountPercent: 10 }));
    assert.equal(await charge("old"), 90);
    combo = await done(edit(combo, { discountPercent: null }));
    assert.equal(await charge("old"), 100);
});

test("a price that changed while the admin was choosing is refused, and nothing is saved", async () => {
    const main = await fixed("main", 60);
    const combo = await done(addCombo(comboBody([line(main, 2)], { comboTotal: 120 })), 201);
    await prisma.product.update({ where: { id: main.id }, data: { basePrice: 70 } });
    await refused(edit(combo, { nameAr: "جديد", comboItems: [line(main, 3)], comboTotal: 180 }), "COMBO_PRICES_CHANGED");
    const same = await open(combo.id);
    assert.deepEqual([same.nameAr, same.comboItems[0].quantity, same.basePrice], ["كومبو", 2, "130.00"]);
    const saved = await done(edit(combo, { comboItems: [line(main, 3)], comboTotal: 210 }));
    // The admin's price never moves by itself
    assert.deepEqual([saved.comboItems[0].quantity, saved.basePrice], [3, "130.00"]);
});
