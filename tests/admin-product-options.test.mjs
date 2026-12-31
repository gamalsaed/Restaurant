import assert from "node:assert/strict";
import { after, afterEach, before, beforeEach, test } from "node:test";
import sharp from "sharp";
import { addCategory, addProduct } from "./fixtures.mjs";
import {
    addOrder, adminProduct, adminProducts, prisma, productAction, productExtras, productImages, publishNewProduct, signUp,
} from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const { getMenu } = await load("app/[locale]/(customer)/products/_services/product.service.ts");
const { getCheckoutProducts } = await load("shared/_services/checkout-catalog.service.ts");
const { getImageStorageUrl, isProductImage, maxImageBytes, maxImageSide } = await load("shared/_utils/product-image.utils.ts");

let admin;
let category;
let off;
let tahini;
let pickles;

before(async () => {
    admin = await signUp({ role: "admin" });
});
beforeEach(async () => {
    globalThis.revalidatedTags = [];
    await prisma.orderItem.deleteMany();
    await prisma.order.deleteMany();
    await prisma.comboItem.deleteMany();
    await prisma.productExtra.deleteMany();
    await prisma.productVariant.deleteMany();
    await prisma.product.deleteMany();
    await prisma.category.deleteMany();
    category = await addCategory("sandwiches", "السندوتشات", "Sandwiches");
    off = await addCategory("off", "مقفول", "Closed", { isActive: false });
    tahini = await addProduct(category, { slug: "tahini", nameAr: "طحينة", basePrice: 5, isAddon: true, displayOrder: 1 });
    pickles = await addProduct(category, { slug: "pickles", nameAr: "مخلل", basePrice: 3, isAddon: true, displayOrder: 2 });
});
after(() => stop(prisma));

const headers = (user = admin) => user.bearer;
const sandwich = (data) => ({ nameAr: "كبدة", nameEn: "Liver", categoryId: category.id, kind: "SANDWICH", isAvailable: true, ...data });
const row = (nameAr, price, data) => ({ nameAr, price, isAvailable: true, ...data });
const baladi = () => row("بلدي", "40", { nameEn: "Baladi" });
const fino = () => row("فينو", "35");
const confirmed = (choice) => ({ ...choice, confirmedPrice: choice.price });

const done = async (request, expected = 200) => {
    const { status, data } = await request;
    assert.equal(status, expected, JSON.stringify(data));
    return data.data;
};
const refused = async (request, code, status = 409) => {
    const result = await request;
    assert.deepEqual([result.status, result.data.code], [status, code]);
};
const create = (data) => adminProducts("POST", "", { headers: headers(), body: sandwich(data) });
const createLive = (data) => publishNewProduct({ headers: headers(), body: sandwich(data) });
const open = async (id) => done(adminProduct("GET", id, { headers: headers() }));
const edit = ({ id, updatedAt }, changes) => adminProduct("PATCH", id, { headers: headers(), body: { ...changes, updatedAt } });
const publish = ({ id, updatedAt }, product) => productAction("publish", id, { headers: headers(), body: { updatedAt, product } });
// The saved choices as the form sends them back, with changes by name
const rows = ({ variants }, changes = {}) =>
    variants.map(({ id, nameAr, nameEn, isAvailable }) => ({ id, nameAr, nameEn, isAvailable, ...changes[nameAr] }));
const show = ({ variants }) => variants.map(({ nameAr, price, priceVerified, isAvailable }) => [nameAr, price, priceVerified, isAvailable]);
const live = (variants = [baladi(), fino()], data) => done(createLive({ variants: variants.map(confirmed), ...data }), 201);
const onMenu = async (slug = "liver") => (await getMenu()).products.find((product) => product.slug === slug);

// ---------- Access ----------

test("only an active admin can publish a new product, read the extras or upload", async () => {
    const requests = [
        (headers) => publishNewProduct({ headers, body: sandwich({ variants: [confirmed(baladi())] }) }),
        (headers) => productExtras({ headers }),
        (headers) => productImages({ headers, text: "x" }),
    ];
    const accounts = [{}, { role: "driver" }, { role: "admin", banned: true }, { role: "admin", archivedAt: new Date() }];
    const users = await Promise.all(accounts.map(signUp));
    for (const send of requests) {
        assert.equal((await send({})).status, 401);
        assert.equal((await send({ authorization: "Bearer made-up" })).status, 401);
        for (const { cookie, bearer } of users) {
            for (const headers of [cookie, bearer]) assert.equal((await send(headers)).status, 403);
        }
    }
    // Another site can't use the admin's cookie
    for (const send of [requests[0], requests[2]]) {
        assert.equal((await send({ cookie: admin.cookie.cookie, origin: "https://evil.example" })).status, 403);
    }
    assert.equal(await prisma.product.count(), 2);
    for (const headers of [admin.cookie, admin.bearer]) {
        const result = await requests[1](headers);
        assert.equal(result.status, 200);
        assert.equal(result.headers.get("cache-control"), "private, no-store");
        assert.equal(result.data.data.length, 2);
    }
    await done(requests[0](admin.cookie), 201);
});

// ---------- Choices ----------

test("an incomplete draft keeps its choices, and an unknown price stays unknown", async () => {
    const draft = await done(create({ variants: [baladi(), row("فينو", "", { isAvailable: false })], extraIds: [pickles.id, tahini.id] }), 201);
    assert.deepEqual([draft.status, draft.basePrice, draft.canChangeKind], ["DRAFT", null, false]);
    assert.deepEqual(show(draft), [["بلدي", "40.00", false, true], ["فينو", null, false, false]]);
    assert.deepEqual(draft.extras.map(({ nameAr, price, isReady }) => [nameAr, price, isReady]), [["مخلل", "3.00", true], ["طحينة", "5.00", true]]);
    assert.deepEqual(await open(draft.id), draft);
    // An empty draft is fine too
    assert.deepEqual((await done(create({ nameEn: null }), 201)).variants, []);
});

test("choices are added, renamed, swapped and moved without losing their ids or confirmations", async () => {
    let product = await live();
    const ids = Object.fromEntries(product.variants.map(({ id, nameAr }) => [nameAr, id]));
    const [first, second] = rows(product);
    product = await done(edit(product, { variants: [{ ...second, nameAr: "بلدي" }, row("شامي", "50", { isAvailable: false }), { ...first, nameAr: "فينو" }] }));
    assert.deepEqual(show(product), [["بلدي", "35.00", true, true], ["شامي", "50.00", false, false], ["فينو", "40.00", true, true]]);
    assert.deepEqual([product.variants[0].id, product.variants[2].id], [ids["فينو"], ids["بلدي"]]);
    assert.equal(product.variants[2].nameEn, "Baladi");
    assert.deepEqual((await open(product.id)).variants, product.variants);
});

test("only a changed price loses its confirmation, and an old one with piasters stays", async () => {
    const { id } = await addProduct(category, {
        slug: "old", nameAr: "قديم", variantType: "BREAD",
        variants: { a: { nameAr: "بلدي", price: 40.5 }, b: { nameAr: "فينو", price: 35.25, priceVerified: false } },
    });
    let product = await open(id);
    product = await done(edit(product, { nameAr: "جديد", variants: rows(product, { بلدي: { nameEn: "Baladi" } }) }));
    assert.deepEqual(show(product), [["بلدي", "40.50", true, true], ["فينو", "35.25", false, true]]);
    for (const price of ["40.50", "0", "-1", "40.5"]) {
        assert.equal((await edit(product, { variants: rows(product, { بلدي: { price } }) })).status, 400, price);
    }
    product = await done(edit(product, { variants: rows(product, { بلدي: { price: "41" } }) }));
    assert.deepEqual(show(product), [["بلدي", "41.00", false, true], ["فينو", "35.25", false, true]]);
});

test("a choice can't be repeated, forgotten, or taken from another product", async () => {
    const product = await done(create({ variants: [baladi(), fino()] }), 201);
    const other = await done(create({ variants: [row("شامي", "20")] }), 201);
    const [first, second] = rows(product);
    for (const variants of [[first, { ...second, nameAr: " بلدي " }], [row("", "10")], [row("a\u0000", "10")], [{ ...first, isAvailable: "yes" }]]) {
        assert.equal((await edit(product, { variants })).status, 400);
    }
    for (const changes of [
        { variants: [first] },
        { variants: [] },
        { variants: [first, second, rows(other)[0]] },
        { variants: [first, first] },
        { variants: [first, second], archivedVariantIds: [second.id] },
        { variants: [first, second], archivedVariantIds: [other.variants[0].id] },
        { archivedVariantIds: [first.id] },
    ]) {
        const { status } = await edit(product, changes);
        assert.ok([400, 409].includes(status), JSON.stringify(changes));
    }
    // The other one was added first in the category, so this one moved down
    assert.deepEqual(await open(product.id), { ...product, displayOrder: 2 });
    assert.deepEqual(await open(other.id), other);
    await refused(create({ kind: "FIXED", variants: [baladi()] }), "CHOICES_CHANGED");
});

test("an archived choice keeps its row and its orders, and adding its name again brings it back", async () => {
    let product = await live();
    const [first, second] = rows(product);
    const { id: customerId } = await signUp();
    const order = await addOrder(customerId, {
        items: { create: { productId: product.id, variantId: second.id, productNameAr: "كبدة", categoryNameAr: "السندوتشات", quantity: 1, unitPrice: 35, lineTotal: 35 } },
    });
    const item = () => prisma.orderItem.findFirst({ where: { orderId: order.id } });
    const saved = await item();

    product = await done(edit(product, { variants: [first], archivedVariantIds: [second.id] }));
    assert.deepEqual(show(product), [["بلدي", "40.00", true, true]]);
    assert.ok((await prisma.productVariant.findUnique({ where: { id: second.id } })).archivedAt);
    assert.deepEqual(await item(), saved);
    assert.equal((await onMenu()).variants.length, 1);

    await refused(edit(product, { variants: [{ ...first, nameAr: "فينو" }] }), "CHOICE_NAME_TAKEN");
    product = await done(edit(product, { variants: [first, row("فينو", "35", { isAvailable: false })] }));
    assert.equal(product.variants[1].id, second.id);
    // The same number as before, but nobody confirmed it now
    assert.deepEqual(show(product)[1], ["فينو", "35.00", false, false]);
    assert.deepEqual(await item(), saved);
});

test("a choice inside a live combo can't be archived, turning it off stops the combo", async () => {
    const product = await live();
    const combo = await addProduct(category, { slug: "combo", nameAr: "كومبو", basePrice: 90 });
    const [first, second] = rows(product);
    await prisma.comboItem.create({ data: { comboId: combo.id, productId: product.id, variantId: second.id } });
    await refused(edit(product, { variants: [first], archivedVariantIds: [second.id] }), "CHOICE_IN_COMBO");
    const saved = await done(edit(product, { variants: [first, { ...second, isAvailable: false }] }));
    assert.equal((await prisma.product.findUnique({ where: { id: combo.id } })).comboStop, "BLOCKED");
    await prisma.product.update({ where: { id: combo.id }, data: { status: "ARCHIVED" } });
    await done(edit(saved, { variants: [first], archivedVariantIds: [second.id] }));
});

test("the last choice of a product on sale stays, until the product itself is off", async () => {
    const product = await live([baladi()]);
    const [only] = rows(product);
    const isOff = [{ ...only, isAvailable: false }];
    await refused(edit(product, { variants: isOff }), "PRODUCT_NEEDS_CHOICE");
    await refused(edit(product, { variants: [], archivedVariantIds: [only.id] }), "PRODUCT_NEEDS_CHOICE");
    const hidden = await done(edit(product, { variants: isOff, isAvailable: false }));
    await refused(edit(hidden, { isAvailable: true }), "PRODUCT_NEEDS_CHOICE");
    await done(edit(hidden, { isAvailable: true, variants: [only] }));
});

test("a published product takes no choice without a price, but an old one doesn't block other edits", async () => {
    const product = await live();
    await refused(edit(product, { variants: [...rows(product), row("شامي", null)] }), "PRODUCT_NOT_READY");
    await refused(edit(product, { variants: rows(product, { فينو: { price: "" } }) }), "PRODUCT_NOT_READY");
    const old = await addProduct(category, { slug: "old", nameAr: "قديم", variants: { a: { nameAr: "بلدي", price: null, priceVerified: false }, b: { nameAr: "فينو", price: 30 } } });
    const opened = await open(old.id);
    const saved = await done(edit(opened, { nameAr: "جديد", variants: rows(opened) }));
    assert.deepEqual(saved.variants, opened.variants);
});

// ---------- Extras ----------

test("only a published add-on with a confirmed price can be offered", async () => {
    const add = (slug, data) => addProduct(category, { slug, nameAr: slug, basePrice: 5, isAddon: true, ...data });
    const bad = [
        await add("draft", { status: "DRAFT" }), await add("archived", { status: "ARCHIVED" }), await add("unconfirmed", { priceVerified: false }),
        await add("free", { basePrice: 0 }), await add("unknown", { basePrice: null }), await add("normal", { isAddon: false }),
        await add("weight", { pricingType: "WEIGHT" }), { id: "gone" },
    ];
    const outOfStock = await add("out", { isAvailable: false, displayOrder: 3 });
    const extras = await done(productExtras({ headers: headers() }));
    assert.deepEqual(extras.map(({ id, isReady }) => [id, isReady]), [[tahini.id, true], [pickles.id, true], [outOfStock.id, false]]);

    const product = await done(create({ extraIds: [tahini.id] }), 201);
    for (const { id } of [...bad, product]) await refused(edit(product, { extraIds: [tahini.id, id] }), "EXTRA_UNAVAILABLE");
    assert.equal((await edit(product, { extraIds: [tahini.id, tahini.id] })).status, 400);
    await refused(create({ kind: "ADDON", extraIds: [tahini.id] }), "EXTRA_UNAVAILABLE");
    assert.deepEqual(await open(product.id), product);
});

test("extras keep their order, unlinking deletes only the link, and an old link that isn't ready may stay", async () => {
    let product = await live(undefined, { extraIds: [pickles.id, tahini.id] });
    assert.deepEqual((await onMenu()).extras.map(({ slug, price }) => [slug, price]), [["pickles", 3], ["tahini", 5]]);
    await prisma.product.update({ where: { id: pickles.id }, data: { status: "ARCHIVED" } });
    product = await done(edit(product, { extraIds: [tahini.id, pickles.id] }));
    assert.deepEqual(product.extras.map(({ id, isReady }) => [id, isReady]), [[tahini.id, true], [pickles.id, false]]);
    assert.deepEqual((await onMenu()).extras.map(({ slug }) => slug), ["tahini"]);
    product = await done(edit(product, { extraIds: [] }));
    assert.deepEqual(product.extras, []);
    assert.equal(await prisma.product.count({ where: { isAddon: true } }), 2);
    // Archived in the meantime, so it can't come back
    await refused(edit(product, { extraIds: [pickles.id] }), "EXTRA_UNAVAILABLE");
});

// ---------- One save ----------

test("fields an old app doesn't know about are never cleared", async () => {
    const product = await live(undefined, { extraIds: [tahini.id] });
    const saved = await done(edit(product, { nameAr: "جديد", basePrice: "" }));
    assert.deepEqual([saved.variants, saved.extras], [product.variants, product.extras]);
});

test("a change to only a choice or an extra makes the older copy stale", async () => {
    const product = await done(create({ variants: [baladi()] }), 201);
    const variants = rows(product, { بلدي: { price: "45" } });
    const saved = await done(edit(product, { variants }));
    assert.ok(saved.updatedAt > product.updatedAt);
    await refused(edit(product, { extraIds: [tahini.id] }), "PRODUCT_CHANGED");
    await done(edit(saved, { extraIds: [tahini.id] }));
    await refused(edit(saved, { variants }), "PRODUCT_CHANGED");
});

test("when two saves of the same copy arrive together, one wins whole", async () => {
    const product = await done(create({ variants: [baladi()] }), 201);
    const results = await Promise.all(["50", "60"].map((price) =>
        publish(product, { nameAr: price, variants: rows(product, { بلدي: { price, confirmedPrice: price } }) })));
    assert.deepEqual(results.map(({ status }) => status).sort(), [200, 409]);
    const saved = await open(product.id);
    assert.equal(saved.variants[0].price, `${saved.nameAr}.00`);
});

test("a failure in the last step leaves nothing behind", async (t) => {
    const count = () => Promise.all([prisma.product.count(), prisma.productVariant.count(), prisma.productExtra.count()]);
    const before = await count();
    const variants = [confirmed(baladi())];
    await refused(createLive({ variants, extraIds: ["gone"] }), "EXTRA_UNAVAILABLE");
    await refused(createLive({ variants: [confirmed(baladi()), fino()], extraIds: [tahini.id] }), "PRODUCT_NOT_READY");
    assert.deepEqual(await count(), before);

    const product = await done(create({ variants: [baladi()], extraIds: [tahini.id] }), 201);
    const changes = { nameAr: "جديد", variants: [...rows(product, { بلدي: { price: "45" } }), fino()], extraIds: [pickles.id] };
    await refused(publish(product, changes), "PRODUCT_NOT_READY");
    t.mock.method(console, "error", () => {});
    await prisma.$executeRaw`ALTER TABLE "ProductExtra" RENAME TO "Broken"`;
    const broken = await edit(product, changes);
    await prisma.$executeRaw`ALTER TABLE "Broken" RENAME TO "ProductExtra"`;
    assert.equal(broken.status, 500);
    assert.deepEqual(await open(product.id), product);
});

// ---------- Publishing ----------

test("a plate is created and published in one request, and the customer gets it", async () => {
    const plate = await done(createLive({
        kind: "PLATE", extraIds: [tahini.id], variants: [confirmed(row("وسط", "60")), confirmed(row("كبير", "90")), row("عائلي", null, { isAvailable: false })],
    }), 201);
    assert.deepEqual([plate.status, plate.variantType, plate.basePrice], ["PUBLISHED", "SIZE", null]);
    assert.deepEqual(show(plate), [["وسط", "60.00", true, true], ["كبير", "90.00", true, true], ["عائلي", null, false, false]]);
    assert.deepEqual((await onMenu()).variants.map(({ price, isAvailable }) => [price, isAvailable]), [[60, true], [90, true], [null, false]]);
    assert.equal((await getCheckoutProducts([plate.slug]))[0].isAvailable, true);
    assert.deepEqual(globalThis.revalidatedTags, [["categories", { expire: 0 }]]);
});

test("products with one price are published the same way", async () => {
    for (const kind of ["FIXED", "ADDON", "WEIGHT"]) {
        const data = { kind, nameEn: kind, basePrice: "45" };
        await refused(createLive(data), "PRODUCT_NOT_READY");
        await refused(createLive({ ...data, confirmedPrice: "44" }), "PRODUCT_NOT_READY");
        const product = await done(createLive({ ...data, confirmedPrice: "45.00" }), 201);
        assert.deepEqual([product.status, product.basePrice, product.priceVerified], ["PUBLISHED", "45.00", true]);
    }
});

test("nothing incomplete is published, whatever the request says", async () => {
    const flags = { status: "PUBLISHED", priceVerified: true };
    for (const variants of [[], [baladi()], [{ ...baladi(), ...flags }], [row("بلدي", null)], [confirmed(row("بلدي", "40", { isAvailable: false }))], [{ ...baladi(), confirmedPrice: "4" }]]) {
        await refused(createLive({ variants, ...flags }), "PRODUCT_NOT_READY");
    }
    for (const confirmedPrice of ["", "0x28", "-40", "4e1", 40]) {
        assert.equal((await createLive({ variants: [{ ...baladi(), confirmedPrice }] })).status, 400);
    }
    await refused(createLive({ variants: [confirmed(baladi())], categoryId: off.id }), "CATEGORY_UNAVAILABLE");
    assert.equal(await prisma.product.count(), 2);
});

test("a normal save never confirms or publishes, even when it asks to", async () => {
    const flags = { status: "PUBLISHED", priceVerified: true, confirmedPrice: "40" };
    const draft = await done(create({ ...flags, variants: [{ ...baladi(), ...flags }] }), 201);
    const saved = await done(edit(draft, { ...flags, variants: rows(draft, { بلدي: flags }) }));
    for (const product of [draft, saved]) assert.deepEqual([product.status, product.variants[0].priceVerified], ["DRAFT", false]);
    // Fields next to the date don't count either, only the ones in "product"
    const { id, updatedAt } = saved;
    await refused(productAction("publish", id, { headers: headers(), body: { updatedAt, confirmedPrice: "40", variants: rows(saved, { بلدي: flags }) } }), "PRODUCT_NOT_READY");
});

test("a draft is completed and published in one save", async () => {
    let product = await done(create({ variants: [row("بلدي", null)] }), 201);
    product = await done(publish(product, {
        nameAr: "كبدة إسكندراني", extraIds: [tahini.id], variants: [...rows(product, { بلدي: { price: "40", confirmedPrice: "40" } }), confirmed(fino())],
    }));
    assert.deepEqual([product.status, product.nameAr, product.extras.length], ["PUBLISHED", "كبدة إسكندراني", 1]);
    assert.deepEqual(show(product), [["بلدي", "40.00", true, true], ["فينو", "35.00", true, true]]);
});

test("a save on a published product confirms only the prices it names", async () => {
    const { id } = await addProduct(category, {
        slug: "liver", nameAr: "كبدة", variantType: "BREAD",
        variants: { a: { nameAr: "بلدي", price: 40 }, b: { nameAr: "فينو", price: 30, priceVerified: false }, c: { nameAr: "شامي", price: null, priceVerified: false } },
    });
    let product = await open(id);
    product = await done(publish(product, { variants: rows(product, { بلدي: { price: "45", confirmedPrice: "45" } }) }));
    assert.deepEqual(show(product), [["بلدي", "45.00", true, true], ["فينو", "30.00", false, true], ["شامي", null, false, true]]);
    assert.equal(product.status, "PUBLISHED");
    // Without a confirmation the new price is saved, but customers don't see it
    product = await done(edit(product, { variants: rows(product, { بلدي: { price: "50" } }) }));
    assert.equal(product.status, "PUBLISHED");
    assert.deepEqual((await onMenu()).variants.map(({ price }) => price), [null, null, null]);
    // A fraction saved before the rule can be confirmed as it is
    await prisma.productVariant.updateMany({ where: { productId: id, nameAr: "فينو" }, data: { price: 30.5 } });
    const whole = await done(publish(product, { variants: rows(product, { فينو: { confirmedPrice: "30.50" } }) }));
    assert.deepEqual(show(whole)[1], ["فينو", "30.50", true, true]);
});

test("a published product stays published in a category that was turned off", async () => {
    const product = await live();
    await prisma.category.update({ where: { id: category.id }, data: { isActive: false } });
    const saved = await done(publish(product, { nameAr: "جديد", variants: rows(product, { بلدي: { price: "45", confirmedPrice: "45" } }) }));
    assert.deepEqual([saved.status, saved.nameAr], ["PUBLISHED", "جديد"]);
    await refused(publish(saved, { categoryId: off.id }), "CATEGORY_UNAVAILABLE");
});

test("customers follow the choices: a price change, a choice that is off, an archived extra", async () => {
    const product = await live(undefined, { extraIds: [tahini.id] });
    await done(edit(product, { variants: rows(product, { فينو: { isAvailable: false } }) }));
    assert.deepEqual((await onMenu()).variants.map(({ nameAr, isAvailable }) => [nameAr, isAvailable]), [["بلدي", true], ["فينو", false]]);
    await done(productAction("archive", tahini.id, { headers: headers(), body: { updatedAt: (await open(tahini.id)).updatedAt } }));
    const [checkout] = await getCheckoutProducts(["liver"]);
    assert.deepEqual((await onMenu()).extras, []);
    assert.deepEqual(checkout.extras.map(({ isAvailable }) => isAvailable), [false]);
});

test("an extra goes to every product at once, last in each list, and nowhere it shouldn't", async () => {
    const linkAll = (id, body = {}, user = headers()) => productAction("link-all", id, { headers: user, body });
    const links = async () => Object.fromEntries((await prisma.product.findMany({ include: { allowedExtras: { orderBy: { displayOrder: "asc" } } } })).map(({ slug, allowedExtras }) => [slug, allowedExtras.map(({ extraId }) => extraId)]));
    const has = await live(undefined, { extraIds: [tahini.id, pickles.id] });
    const other = await live(undefined, { nameEn: "Burger", extraIds: [pickles.id] });
    const opened = await live(undefined, { nameEn: "Opened" });
    await addProduct(off, { slug: "draft", nameAr: "مسودة", basePrice: 9, status: "DRAFT" });
    await addProduct(category, { slug: "gone", nameAr: "مؤرشف", basePrice: 9, status: "ARCHIVED" });

    const customer = await signUp();
    assert.equal((await linkAll(tahini.id, {}, {})).status, 401);
    for (const user of [customer.cookie, customer.bearer]) assert.equal((await linkAll(tahini.id, {}, user)).status, 403);
    assert.deepEqual((await links()).burger, [pickles.id]);

    assert.deepEqual(await done(linkAll(tahini.id, { exceptId: opened.id })), { linked: 2 });
    assert.deepEqual(await links(), {
        liver: [tahini.id, pickles.id], burger: [pickles.id, tahini.id], draft: [tahini.id],
        opened: [], gone: [], tahini: [], pickles: [],
    });
    // A form from before has an old list. The ones that didn't change can still be saved
    await refused(edit(other, { nameAr: "قديم" }), "PRODUCT_CHANGED");
    for (const product of [has, opened]) await done(edit(product, { nameAr: "جديد" }));
    assert.deepEqual((await onMenu("burger")).extras.length, 2);

    // Again: nothing left except the one that was open
    assert.deepEqual(await done(linkAll(tahini.id)), { linked: 1 });
    assert.deepEqual(await done(linkAll(tahini.id)), { linked: 0 });

    const draft = await addProduct(category, { slug: "sauce", nameAr: "صوص", basePrice: 5, isAddon: true, status: "DRAFT" });
    for (const { id } of [draft, other]) await refused(linkAll(id), "EXTRA_UNAVAILABLE");
    assert.equal((await linkAll("nope")).status, 404);
    assert.equal((await linkAll(tahini.id, { exceptId: 5 })).status, 400);
});

// ---------- Repeated English names ----------

test("products can share an English name when they are published, whatever happened to the first", async () => {
    const sizes = [row("وسط", "60"), row("كبير", "90")];
    const same = { nameEn: "Fresh Liver", categoryId: category.id };
    const first = await live(undefined, same);
    assert.equal(first.slug, "fresh-liver");

    const others = [await live(sizes, { ...same, kind: "PLATE" }), await live(undefined, same)];
    await done(productAction("archive", first.id, { headers: headers(), body: { updatedAt: first.updatedAt } }));
    others.push(await live(undefined, same));
    const draft = await done(create({ ...same, variants: sizes }), 201);
    assert.equal(draft.status, "DRAFT");
    others.push(await done(publish(draft, { variants: draft.variants.map(({ id, nameAr, isAvailable, price }) => ({ id, nameAr, isAvailable, confirmedPrice: price })) })));
    // All at once, the database decides who gets the short address
    others.push(...(await Promise.all([1, 2, 3, 4].map(() => live(undefined, same)))));

    for (const product of others) {
        assert.match(product.slug, /^fresh-liver-[0-9a-f]{8}$/);
        assert.deepEqual([product.status, product.category.id, product.variants.length], ["PUBLISHED", category.id, 2]);
    }
    const saved = await prisma.product.findMany({ where: { nameEn: "Fresh Liver" }, include: { variants: true } });
    assert.equal(saved.length, others.length + 1);
    for (const field of ["slug", "sku"]) assert.equal(new Set(saved.map((product) => product[field])).size, saved.length);
    assert.ok(saved.every(({ variants }) => variants.length === 2));
    // The archived one keeps its own address
    assert.deepEqual(saved.flatMap(({ id, slug, status }) => (status === "ARCHIVED" ? [[id, slug]] : [])), [[first.id, "fresh-liver"]]);
});

test("a repeated name doesn't get a product into a category that is off or gone", async () => {
    await live(undefined, { nameEn: "Fresh Liver" });
    for (const categoryId of [off.id, "nope"]) {
        await refused(publishNewProduct({ headers: headers(), body: sandwich({ nameEn: "Fresh Liver", categoryId, variants: [confirmed(baladi())] }) }), "CATEGORY_UNAVAILABLE");
    }
    assert.equal(await prisma.product.count({ where: { nameEn: "Fresh Liver" } }), 1);
});

// ---------- Pictures ----------

const storage = "https://project.supabase.co";
const bucket = `${storage}/storage/v1/object/public/images/`;
const realFetch = globalThis.fetch;
const setStorage = (url = storage, key = "test-only-key") => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = url;
    process.env.SUPABASE_SECRET_KEY = key;
};
afterEach(() => {
    globalThis.fetch = realFetch;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SECRET_KEY;
});

// Real pictures. The noise gives them enough data to cut and damage
const paint = (width, height, sigma = 30) =>
    sharp({ create: { width, height, channels: 3, background: "#a33", noise: { type: "gaussian", mean: 128, sigma } } });
const jpeg = await paint(48, 32).jpeg().toBuffer();
const png = await paint(48, 32).png().toBuffer();
const upload = (text, extra) => productImages({ headers: { ...headers(), ...extra }, text });

test("only our own files and our own bucket are pictures", async () => {
    assert.equal(isProductImage(`${bucket}a.jpg`), false);
    setStorage();
    for (const url of ["/images/products/burger.jpg", `${bucket}a.jpg`, `${bucket}b/c-1.PNG`, `${bucket}products/1-a.webp`]) assert.ok(isProductImage(url), url);
    for (const url of [
        `${bucket}a.jpg?token=x`, `${bucket}a.jpg#x`, `${bucket}../secret/a.jpg`, `${bucket}%2e%2e/a.jpg`, `${bucket}a.svg`, bucket,
        `${storage}/storage/v1/object/sign/images/a.jpg`, `${storage}/storage/v1/object/public/other/a.jpg`,
        "http://project.supabase.co/storage/v1/object/public/images/a.jpg", "https://user:pass@project.supabase.co/storage/v1/object/public/images/a.jpg",
        "https://project.supabase.co.evil.example/storage/v1/object/public/images/a.jpg", "https://localhost/a.jpg", "https://images.pexels.com/a.jpg",
        `${storage}/storage/v1/object/public/product-images/a.jpg`, `${storage}/storage/v1/object/public/images-old/a.webp`,
        "https://drive.google.com/file/d/1/view", "data:image/png;base64,AAAA",
    ]) assert.equal(isProductImage(url), false, url);
    for (const url of ["http://project.supabase.co", "nonsense", ""]) {
        setStorage(url);
        assert.equal(getImageStorageUrl(), undefined);
    }

    setStorage();
    const { id } = await live(undefined, { imageUrl: `${bucket}a.jpg` });
    assert.equal((await onMenu()).imageUrl, `${bucket}a.jpg`);
    assert.equal((await create({ imageUrl: "https://other.example/a.jpg" })).status, 400);
    // An old address nobody allowed stays saved, and customers get the empty picture
    await prisma.product.update({ where: { id }, data: { imageUrl: "https://old.example/a.jpg" } });
    assert.equal((await done(edit(await open(id), { nameAr: "جديد" }))).imageUrl, "https://old.example/a.jpg");
    assert.equal((await onMenu()).imageUrl, null);
});

test("an upload goes to our bucket under a new name, and the key stays on the server", async () => {
    setStorage();
    const sent = [];
    globalThis.fetch = async (url, options) => {
        sent.push({ url, ...options });
        return Response.json({ Key: "x" });
    };
    for (const file of [jpeg, png]) {
        const { imageUrl } = await done(upload(file, { "content-type": "text/html", "x-file-name": "../../evil.svg" }), 201);
        const request = sent.at(-1);
        const name = imageUrl.slice(bucket.length);
        assert.match(name, /^products\/[0-9a-f-]{36}\.webp$/);
        assert.equal(request.url, `${storage}/storage/v1/object/images/${name}`);
        assert.deepEqual([request.method, request.redirect, request.headers], ["POST", "error", { apikey: "test-only-key", "content-type": "image/webp" }]);
        // What is stored opens, it's really WebP, and it keeps its small size
        const { data, info } = await sharp(request.body).toBuffer({ resolveWithObject: true });
        assert.ok(data.length > 0);
        assert.deepEqual([info.format, info.width, info.height], ["webp", 48, 32]);
        assert.ok(isProductImage(imageUrl));
    }
    assert.notEqual(sent[0].url, sent[1].url);
});

test("a photo is stored in a size that fits the menu, whatever its shape", async () => {
    setStorage();
    let stored;
    globalThis.fetch = async (url, { body }) => {
        stored = Buffer.from(body);
        return Response.json({});
    };
    const plain = (width, height) => sharp({ create: { width, height, channels: 3, background: "#a33" } });
    for (const [name, file, size] of [
        ["wide", await plain(3000, 2000).jpeg().toBuffer(), [1200, 800]],
        ["tall", await plain(1500, 3000).png().toBuffer(), [800, 1600]],
        ["turned by the phone", await plain(3000, 2000).withMetadata({ orientation: 6 }).jpeg().toBuffer(), [1067, 1600]],
        ["small", await plain(300, 200).jpeg().toBuffer(), [300, 200]],
    ]) {
        await done(upload(file), 201);
        const { format, width, height } = await sharp(stored).metadata();
        assert.deepEqual([format, width, height], ["webp", ...size], name);
        assert.ok(stored.length <= 300 * 1024, name);
    }

    // Noise is the hardest thing to compress. It gets smaller, but not below the quality we keep
    await done(upload(await paint(1500, 2000, 60).jpeg().toBuffer()), 201);
    const { format, width } = await sharp(stored).metadata();
    assert.deepEqual([format, width], ["webp", 1000]);
    assert.ok(stored.length <= maxImageBytes);
});

test("a picture that doesn't open, or opens too big, never reaches the storage", async () => {
    setStorage();
    let calls = 0;
    globalThis.fetch = async () => {
        calls++;
        return Response.json({});
    };
    const damage = (file) => {
        const copy = Buffer.from(file);
        copy.fill(0xff, copy.length >> 1, (copy.length >> 1) + 40);
        return copy;
    };
    const cut = (file, part) => file.subarray(0, Math.floor(file.length * part));
    const broken = {
        "only a JPEG start": new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]),
        "only a PNG start": png.subarray(0, 9),
        "a PNG start on a JPEG": Buffer.concat([png.subarray(0, 8), jpeg]),
        ...Object.fromEntries([0.3, 0.6, 0.98].flatMap((part) => [[`JPEG ${part}`, cut(jpeg, part)], [`PNG ${part}`, cut(png, part)]])),
        "damaged JPEG": damage(jpeg),
        "damaged PNG": damage(png),
    };
    for (const [name, file] of Object.entries(broken)) {
        const { status, data } = await upload(file);
        assert.deepEqual([status, data], [415, { error: "The image is damaged" }], name);
    }

    // Small files, huge pictures
    const plain = (width, height) => sharp({ create: { width, height, channels: 3, background: "#fff" } });
    for (const file of [
        await plain(maxImageSide + 1, 10).png().toBuffer(), await plain(10, maxImageSide + 1).jpeg().toBuffer(), await plain(9000, 9000).png().toBuffer(),
    ]) {
        assert.ok(file.length < maxImageBytes);
        assert.equal((await upload(file)).status, 413);
    }
    assert.equal(calls, 0);
    assert.equal((await upload(await plain(maxImageSide, maxImageSide).png().toBuffer())).status, 201);
});

test("a stored photo stands the right way up and hides nothing", async () => {
    setStorage();
    let stored;
    globalThis.fetch = async (url, { body }) => {
        stored = Buffer.from(body);
        return Response.json({});
    };
    const photo = await paint(48, 32).withExif({ IFD0: { Copyright: "secret-place" } }).withMetadata({ orientation: 6 }).jpeg().toBuffer();
    assert.ok((await sharp(photo).metadata()).orientation === 6 && photo.includes("secret-place"));
    await done(upload(Buffer.concat([photo, Buffer.from("<script>hidden</script>")])), 201);
    const { width, height, exif, orientation } = await sharp(stored).metadata();
    assert.deepEqual([width, height, exif, orientation], [32, 48, undefined, undefined]);
    assert.ok(!stored.includes("hidden") && !stored.includes("secret-place"));

    // The clear background of a PNG stays
    await done(upload(await sharp({ create: { width: 8, height: 8, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer()), 201);
    assert.equal((await sharp(stored).stats()).isOpaque, false);
});

test("only an admin's picture is opened", async () => {
    setStorage();
    globalThis.fetch = async () => assert.fail("nothing may be sent");
    const broken = png.subarray(0, 9);
    const customer = await signUp();
    assert.equal((await productImages({ text: broken })).status, 401);
    // 403 and not 415, so the file wasn't looked at
    for (const account of [customer.cookie, customer.bearer]) assert.equal((await productImages({ headers: account, text: broken })).status, 403);
    assert.equal((await productImages({ headers: { ...admin.cookie, origin: "https://evil.example" }, text: broken })).status, 403);
});

test("a wrong or huge file, a missing setup and a storage failure save nothing", async (t) => {
    let calls = 0;
    globalThis.fetch = async () => {
        calls++;
        return Response.json({ message: "private detail" }, { status: 403 });
    };
    assert.equal((await upload(jpeg)).status, 503);
    setStorage(storage, "");
    assert.equal((await upload(jpeg)).status, 503);
    setStorage();
    for (const file of ["", "<svg/>", "<html>", "GIF89a"]) assert.equal((await upload(file)).status, 415);
    const huge = new Uint8Array(maxImageBytes + 1);
    huge.set(jpeg);
    assert.equal((await upload(huge)).status, 413);
    assert.equal(calls, 0);

    const { mock } = t.mock.method(console, "error", () => {});
    const { status, data } = await upload(jpeg);
    assert.deepEqual([status, data], [500, { error: "Something went wrong" }]);
    const log = String(mock.calls[0].arguments[1]);
    assert.ok(!log.includes("test-only-key") && !log.includes("private detail"));
});
