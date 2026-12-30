// Real orders, placed through the API from the database menu, then delivered and ordered again
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { seedMenu } from "./fixtures.mjs";
import { addAddress, addOrder, addZone, placeOrder, prisma, run, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const { reorder } = await load("features/reorder/_actions/reorder.actions.ts");

let customer, addressId, menu;
before(async () => {
    menu = await seedMenu();
    await addZone(0, 10, 20);
    customer = await signUp({ phoneNumber: "01012345678" });
    addressId = await addAddress(customer);
    await prisma.restaurantSettings.create({ data: { nameAr: "Test", isOpen: true } });
});
after(() => stop(prisma));

const item = (productSlug, changes) => ({
    productSlug, variantId: null, weightGrams: null, extraSlugs: [], customerNotes: null, quantity: 1, ...changes,
});
// One of each kind of product: a choice with an extra, a weight and a fixed price
const basket = () => [
    item("hawawshi", { variantId: menu.hawawshi.spicy, extraSlugs: ["extra-tahini"], customerNotes: "No onions", quantity: 2 }),
    item("lamb-chops-kilo", { weightGrams: 250 }),
    item("hummus"),
];

async function place(items) {
    const body = { submissionKey: crypto.randomUUID(), addressId, buildingNumber: "12", items };
    const { status, data } = await placeOrder({ headers: customer.cookie, body });
    assert.equal(status, 201, JSON.stringify(data));
    return data.data;
}
async function deliver(items = basket()) {
    const { id } = await place(items);
    await prisma.order.update({ where: { id }, data: { status: "DELIVERED", deliveredAt: new Date() } });
    return id;
}
const again = (orderId) => run(customer.cookie, () => reorder(orderId));
const readItems = (orderId) =>
    prisma.orderItem.findMany({ where: { orderId }, orderBy: { id: "asc" }, include: { extras: true } });
const ids = async (orderId) =>
    (await readItems(orderId)).map(({ productId, variantId, extras }) => [productId, variantId, extras.map(({ extraProductId }) => extraProductId)]);
const slugs = ({ items }) => items.map(({ productSlug }) => productSlug);
const names = ({ unavailable }) => unavailable.map(({ nameEn }) => nameEn);
const counts = () => Promise.all([prisma.order.count(), prisma.orderItem.count(), prisma.orderEvent.count(), prisma.notification.count()]);

const rows = { product: (args) => prisma.product.update(args), variant: (args) => prisma.productVariant.update(args), category: (args) => prisma.category.update(args) };
// Changes the menu for one check, then puts it back
async function withChange([table, id, data, undo], work) {
    await rows[table]({ where: { id }, data });
    try {
        await work();
    } finally {
        await rows[table]({ where: { id }, data: undo });
    }
}

test("checkout saves the real database ids of products, choices and extras", async () => {
    const { id } = await place(basket());
    assert.deepEqual(await ids(id), [
        [menu.hawawshi.id, menu.hawawshi.spicy, [menu.tahini.id]],
        [menu.lamb.id, null, []],
        [menu.hummus.id, null, []],
    ]);
});

test("a delivered order is rebuilt exactly, and can be ordered again", async () => {
    const orderId = await deliver();
    const old = await counts();
    const result = await again(orderId);
    assert.deepEqual(result, { error: null, items: basket(), unavailable: [] });
    // Reorder only reads, the customer still goes through checkout
    assert.deepEqual(await counts(), old);

    const second = await place(result.items);
    assert.equal(second.total, "345.00");
    assert.deepEqual(await ids(second.id), await ids(orderId));
});

test("the database menu is used for reorder in production too", async () => {
    const orderId = await deliver();
    const mode = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
        assert.deepEqual(await again(orderId), { error: null, items: basket(), unavailable: [] });
    } finally {
        if (mode === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = mode;
    }
});

test("items are matched by id, so a renamed product is still found", async () => {
    const orderId = await deliver();
    const { id } = menu.hummus;
    await withChange(["product", id, { slug: "hummus-new", nameAr: "جديد", nameEn: "New hummus" }, { slug: "hummus", nameAr: "حمص بالطحينة", nameEn: "Hummus" }], async () => {
        const result = await again(orderId);
        assert.deepEqual([slugs(result), result.unavailable], [["hawawshi", "lamb-chops-kilo", "hummus-new"], []]);
    });
});

test("changed prices are shown with the old and new totals", async () => {
    const orderId = await deliver();
    const changes = [
        ["variant", menu.hawawshi.spicy, { price: 70 }, { price: 60 }],
        ["product", menu.lamb.id, { basePrice: 600 }, { basePrice: 620 }],
        ["product", menu.tahini.id, { basePrice: 8 }, { basePrice: 5 }],
        ["product", menu.hummus.id, { discountPercent: 50 }, { discountPercent: null }],
    ];
    const totals = async () => (await again(orderId)).priceChanges?.map(({ itemIndex, previousTotal, currentTotal }) => [itemIndex, previousTotal, currentTotal]);

    assert.equal(await totals(), undefined);
    // 2 x (60 + 5) becomes 2 x (70 + 5), then each of the others on its own
    for (const [change, expected] of [
        [changes[0], [[0, "130.00", "150.00"]]],
        [changes[1], [[1, "155.00", "150.00"]]],
        [changes[2], [[0, "130.00", "136.00"]]],
        [changes[3], [[2, "40.00", "20.00"]]],
    ]) {
        await withChange(change, async () => assert.deepEqual(await totals(), expected));
    }
    // The saved order keeps what was paid
    assert.deepEqual((await readItems(orderId)).map(({ lineTotal }) => lineTotal.toFixed(2)), ["130.00", "155.00", "40.00"]);
});

test("an unavailable product, choice, extra or category leaves only its item out", async () => {
    const orderId = await deliver();
    const off = (table, id, data, undo) => [table, id, data, undo];
    const { hawawshi, hummus, tahini, categories } = menu;
    const cases = [
        ["sold out product", off("product", hummus.id, { isAvailable: false }, { isAvailable: true }), "Hummus"],
        ["unpublished product", off("product", hummus.id, { status: "DRAFT" }, { status: "PUBLISHED" }), "Hummus"],
        ["unconfirmed price", off("product", hummus.id, { priceVerified: false }, { priceVerified: true }), "Hummus"],
        ["category turned off", off("category", categories.byKilo.id, { isActive: false }, { isActive: true }), "Lamb chops by the kilo"],
        ["unavailable choice", off("variant", hawawshi.spicy, { isAvailable: false }, { isAvailable: true }), "Hawawshi"],
        ["archived choice", off("variant", hawawshi.spicy, { archivedAt: new Date() }, { archivedAt: null }), "Hawawshi"],
        ["unconfirmed choice", off("variant", hawawshi.spicy, { priceVerified: false }, { priceVerified: true }), "Hawawshi"],
        ["unavailable extra", off("product", tahini.id, { isAvailable: false }, { isAvailable: true }), "Hawawshi"],
        ["no longer an add-on", off("product", tahini.id, { isAddon: false }, { isAddon: true }), "Hawawshi"],
    ];
    for (const [name, change, missing] of cases) {
        await withChange(change, async () => {
            const result = await again(orderId);
            assert.deepEqual(names(result), [missing], name);
            assert.equal(result.items.length, 2, name);
        });
    }

    const link = { productId_extraId: { productId: hawawshi.id, extraId: tahini.id } };
    await prisma.productExtra.delete({ where: link });
    try {
        assert.deepEqual(names(await again(orderId)), ["Hawawshi"], "extra not offered for this product");
    } finally {
        await prisma.productExtra.create({ data: { productId: hawawshi.id, extraId: tahini.id } });
    }
});

test("a deleted product, choice or extra is never replaced by another one", async () => {
    // Their own products, so the shared menu stays whole
    const { sides } = menu.categories;
    const add = (slug, data) => prisma.product.create({
        data: { sku: slug, slug, categoryId: sides.id, nameAr: slug, nameEn: slug, basePrice: 10, priceVerified: true, status: "PUBLISHED", isAvailable: true, ...data },
        include: { variants: true },
    });
    const sauce = await add("gone-sauce", { isAddon: true });
    const sized = await add("gone-size", {
        pricingType: "VARIANT", basePrice: null,
        variants: { create: ["small", "large"].map((nameAr) => ({ nameAr, price: 10, priceVerified: true, isAvailable: true })) },
    });
    const dish = await add("gone-dish");
    await add("sauced", { allowedExtras: { create: { extraId: sauce.id } } });
    const orderId = await deliver([
        item("gone-dish"),
        item("gone-size", { variantId: sized.variants[0].id }),
        item("sauced", { extraSlugs: ["gone-sauce"] }),
        item("hummus"),
    ]);

    await prisma.product.delete({ where: { id: dish.id } });
    await prisma.productVariant.delete({ where: { id: sized.variants[0].id } });
    await prisma.productExtra.deleteMany({ where: { extraId: sauce.id } });
    await prisma.product.delete({ where: { id: sauce.id } });
    // A new product under the old name and address is a different product
    await add("gone-dish-2", { slug: "gone-dish", nameAr: "gone-dish", nameEn: "gone-dish" });

    const result = await again(orderId);
    assert.deepEqual([slugs(result), names(result)], [["hummus"], ["gone-dish", "gone-size", "sauced"]]);
    await prisma.product.deleteMany({ where: { slug: { in: ["gone-dish", "sauced"] } } });
    await prisma.productVariant.deleteMany({ where: { productId: sized.id } });
    await prisma.product.delete({ where: { id: sized.id } });
});

test("an old order without product ids is never matched by name", async () => {
    // Exactly the names of products on the menu today, but no ids
    const line = (productNameAr, productNameEn, categoryNameAr, lineTotal, data) =>
        ({ productNameAr, productNameEn, categoryNameAr, quantity: 1, unitPrice: lineTotal, lineTotal, ...data });
    const { id } = await addOrder(customer.id, {
        status: "DELIVERED",
        items: {
            create: [
                line("حمص بالطحينة", "Hummus", "الإضافات", 40),
                line("حواوشي", "Hawawshi", "الحواوشي", 60, { variantNameAr: "حار", variantNameEn: "Spicy" }),
            ],
        },
    });
    const old = JSON.stringify(await readItems(id));

    assert.deepEqual(await again(id), {
        error: null,
        items: [],
        unavailable: [{ nameAr: "حمص بالطحينة", nameEn: "Hummus" }, { nameAr: "حواوشي", nameEn: "Hawawshi" }],
    });
    // Nothing was guessed and written back
    assert.equal(JSON.stringify(await readItems(id)), old);
});
