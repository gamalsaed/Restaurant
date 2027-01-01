import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { addCategory, addProduct } from "./fixtures.mjs";
import { addOrder, adminProduct, adminProducts, prisma, productAction, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const { getMenu } = await load("app/[locale]/(customer)/products/_services/product.service.ts");
const { getCheckoutProducts } = await load("shared/_services/checkout-catalog.service.ts");

let admin;
let sandwiches;
let sides;
let closed;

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
    sandwiches = await addCategory("sandwiches", "السندوتشات", "Sandwiches", { displayOrder: 1 });
    sides = await addCategory("sides", "الإضافات", null, { displayOrder: 2 });
    closed = await addCategory("closed", "مقفول", "Closed", { displayOrder: 3, isActive: false });
});
after(() => stop(prisma));

const draft = (data) => ({ nameAr: "كبدة", categoryId: sandwiches.id, kind: "FIXED", ...data });
const create = (body, headers = admin.bearer) => adminProducts("POST", "", { headers, body });
const make = async (data) => {
    const { status, data: body } = await create(draft(data));
    assert.equal(status, 201);
    return body.data;
};
const list = async (query = "") => (await adminProducts("GET", query, { headers: admin.bearer })).data;
const names = async (query) => (await list(query)).data.map(({ nameAr }) => nameAr);
const open = async (id) => (await adminProduct("GET", id, { headers: admin.bearer })).data.data;
const edit = ({ id, updatedAt }, changes, headers = admin.bearer) =>
    adminProduct("PATCH", id, { headers, body: { ...changes, updatedAt } });
const act = (action, { id, updatedAt }, headers = admin.bearer) =>
    productAction(action, id, { headers, body: { updatedAt } });
const must = async (request) => {
    const { status, data } = await request;
    assert.equal(status, 200, JSON.stringify(data));
    return data.data;
};
const refused = async (request, code, status = 409) => {
    const result = await request;
    assert.deepEqual([result.status, result.data.code], [status, code]);
};
const publish = async (product) => must(act("publish", await must(act("verify-price", product))));

// ---------- Access ----------

const requests = (product) => [
    ["list", (headers) => adminProducts("GET", "", { headers })],
    ["create", (headers) => create(draft(), headers)],
    ["open", (headers) => adminProduct("GET", product.id, { headers })],
    ["edit", (headers) => edit(product, { nameAr: "hacked" }, headers)],
    ...["verify-price", "publish", "archive"].map((action) => [action, (headers) => act(action, product, headers)]),
];

test("only an active admin gets in, on every endpoint", async () => {
    const product = await make({ basePrice: "10" });
    const accounts = [
        [{}, 403],
        [{ role: "driver" }, 403],
        [{ role: "driver", banned: true }, 403],
        [{ role: "admin", banned: true }, 403],
        [{ role: "admin", archivedAt: new Date() }, 403],
    ];
    const signedIn = await Promise.all(accounts.map(async ([data, status]) => [await signUp(data), status]));
    for (const [name, send] of requests(product)) {
        for (const headers of [{}, { authorization: "Bearer made-up" }, { ...admin.cookie, authorization: "Bearer made-up" }]) {
            if (headers.cookie && ["list", "open"].includes(name)) continue;
            const { status, data, headers: answer } = await send(headers);
            assert.equal(status, 401, name);
            assert.deepEqual(Object.keys(data), ["error"]);
            assert.equal(answer.get("cache-control"), "private, no-store");
        }
        for (const [{ cookie, bearer }, status] of signedIn) {
            assert.equal((await send(cookie)).status, status, name);
            assert.equal((await send(bearer)).status, status, name);
        }
    }
    assert.deepEqual(await open(product.id), product);
    assert.equal(await prisma.product.count(), 1);
});

test("a cookie from another site can read nothing new and change nothing", async () => {
    const product = await make({ basePrice: "10" });
    const { cookie } = admin.cookie;
    for (const [name, send] of requests(product)) {
        if (["list", "open"].includes(name)) continue;
        assert.equal((await send({ cookie })).status, 403, name);
        assert.equal((await send({ cookie, origin: "https://evil.example" })).status, 403, name);
    }
    assert.deepEqual(await open(product.id), product);
});

test("web and mobile get the same list", async () => {
    await make();
    const [web, mobile] = await Promise.all(
        [admin.cookie, admin.bearer].map(async (headers) => (await adminProducts("GET", "", { headers })).data),
    );
    assert.deepEqual(web, mobile);
    assert.equal(web.data.length, 1);
});

// ---------- Creating ----------

test("a new product is a draft with everything that was typed", async () => {
    const product = await make({
        nameAr: "  كبدة إسكندراني ", nameEn: "Alexandrian Liver", descriptionAr: "سطر\nسطر", descriptionEn: "",
        imageUrl: "/images/products/burger.jpg", basePrice: "45", isAvailable: true, isFeatured: true, displayOrder: 4,
    });
    assert.match(product.sku, /^PRD-[0-9A-F]{8}$/);
    assert.deepEqual(product, {
        id: product.id, sku: product.sku, slug: "alexandrian-liver", updatedAt: product.updatedAt,
        nameAr: "كبدة إسكندراني", nameEn: "Alexandrian Liver", descriptionAr: "سطر\nسطر", descriptionEn: null,
        imageUrl: "/images/products/burger.jpg",
        category: { id: sandwiches.id, nameAr: "السندوتشات", nameEn: "Sandwiches", isActive: true },
        kind: "FIXED", pricingType: "FIXED", variantType: null, isAddon: false,
        basePrice: "45.00", priceVerified: false, variants: [], status: "DRAFT",
        isAvailable: true, isFeatured: true, displayOrder: 1, canChangeKind: true, extraForCount: 0, extras: [],
        comboStop: null, comboItems: [], comboEvent: null, discountPercent: null, discountStartsAt: null, discountEndsAt: null,
    });
    assert.deepEqual(await open(product.id), product);
    // The list stays small, only the product's own page needs the extras and the combo items
    const [listed] = (await list()).data;
    for (const key of ["extras", "comboItems", "comboEvent"]) assert.ok(!(key in listed));
    assert.deepEqual({ ...listed, extras: [], comboItems: [], comboEvent: null }, product);
    assert.deepEqual(globalThis.revalidatedTags, [["categories", { expire: 0 }]]);
});

test("a draft needs only a name, a category and a kind, and its price is unknown, not zero", async () => {
    const product = await make();
    assert.deepEqual(
        [product.basePrice, product.nameEn, product.imageUrl, product.isAvailable, product.isFeatured, product.displayOrder],
        [null, null, null, false, false, 1],
    );
});

test("nobody can send a SKU, a slug, a status or a confirmed price", async () => {
    const extra = { sku: "MINE", slug: "mine", status: "PUBLISHED", priceVerified: true, isAddon: true, id: "mine", discountEndsAt: "2020-01-01", comboStop: "READY" };
    const product = await make({ basePrice: "10", ...extra });
    const saved = await must(edit(product, { nameAr: "جديد", ...extra }));
    for (const row of [product, saved]) {
        assert.ok(row.id !== "mine" && row.sku !== "MINE" && row.slug !== "mine");
        assert.deepEqual([row.status, row.priceVerified, row.isAddon], ["DRAFT", false, false]);
    }
    const { discountEndsAt, comboStop } = await prisma.product.findFirst();
    assert.deepEqual([discountEndsAt, comboStop], [null, null]);
});

test("slugs are safe for checkout, with an Arabic name only, a repeated or a very long one", async () => {
    const arabic = await make();
    const long = await make({ nameEn: "a".repeat(100) });
    const same = [await make({ nameEn: "Liver" }), await make({ nameEn: "Liver" }), await make({ nameEn: "LIVER!" })];
    assert.match(arabic.slug, /^product-[0-9a-f]{8}$/);
    assert.equal(same[0].slug, "liver");
    assert.match(same[1].slug, /^liver-[0-9a-f]{8}$/);
    const slugs = [arabic, long, ...same].map(({ slug }) => slug);
    assert.equal(new Set(slugs).size, 5);
    for (const slug of slugs) assert.match(slug, /^[\w-]{1,100}$/);
    assert.equal(new Set((await list()).data.map(({ sku }) => sku)).size, 5);
});

test("the same name saved many times at once gives different products", async () => {
    const products = await Promise.all(Array.from({ length: 6 }, () => make({ nameEn: "Liver" })));
    for (const field of ["id", "sku", "slug"]) assert.equal(new Set(products.map((row) => row[field])).size, 6);
});

test("bad fields are refused by name, and nothing is saved", async () => {
    const bad = [
        ["nameAr", ["", "   ", "a".repeat(101), "a\u0000b", "a\nb", null, 5]],
        ["nameEn", ["a".repeat(101), 5]],
        ["descriptionAr", ["a".repeat(1001), "a\u0000b"]],
        ["categoryId", ["", null, "a\u0000b"]],
        ["kind", ["", "OTHERS", null, "VARIANT"]],
        ["basePrice", ["0", "0.00", "-5", "0.40", "45.5", "91.75", "٤٥٫٢٥", "45.000", "abc", "1e5", "12345678901", 45, "Infinity"]],
        ["displayOrder", [-1, 1.5, "3", 2147483648, null]],
        ["isAvailable", ["yes", null, 1]],
        ["imageUrl", [
            "https://example.com/a.jpg", "//example.com/a.jpg", "images/a.jpg", "/a.txt", "/images/../a.jpg", "/a b.jpg",
            "/a.jpg?x=1", "\\a.jpg", "/\\a.jpg", "javascript:alert(1).jpg", "https://drive.google.com/file/d/1/view", "/%2e%2e/a.jpg",
        ]],
    ];
    for (const [field, values] of bad) {
        for (const value of values) {
            const { status } = await create(draft({ [field]: value }));
            assert.equal(status, 400, `${field}: ${JSON.stringify(value)}`);
        }
    }
    assert.equal(await prisma.product.count(), 0);
    assert.deepEqual(globalThis.revalidatedTags, []);
});

test("prices keep their digits, Arabic ones too", async () => {
    for (const [typed, saved] of [["45", "45.00"], ["45.00", "45.00"], ["9999999999", "9999999999.00"], ["٤٥٫٠", "45.00"], [" 7 ", "7.00"], ["", null]]) {
        assert.equal((await make({ basePrice: typed })).basePrice, saved);
    }
});

test("each kind is saved in its own shape, and choices never leave a base price", async () => {
    const shapes = {
        SANDWICH: ["VARIANT", "BREAD", false, null],
        PLATE: ["VARIANT", "SIZE", false, null],
        FIXED: ["FIXED", null, false, "30.00"],
        ADDON: ["FIXED", null, true, "30.00"],
        WEIGHT: ["WEIGHT", null, false, "30.00"],
    };
    for (const [kind, shape] of Object.entries(shapes)) {
        const product = await make({ kind, basePrice: "30" });
        assert.equal(product.kind, kind);
        assert.deepEqual([product.pricingType, product.variantType, product.isAddon, product.basePrice], shape);
    }
});

// ---------- Categories ----------

test("a missing or inactive category is refused, never swapped for another", async () => {
    for (const categoryId of ["gone", closed.id]) await refused(create(draft({ categoryId })), "CATEGORY_UNAVAILABLE");
    const product = await make();
    for (const categoryId of ["gone", closed.id]) await refused(edit(product, { categoryId }), "CATEGORY_UNAVAILABLE");
    assert.equal(await prisma.product.count(), 1);
    assert.deepEqual(await open(product.id), product);
});

test("a renamed or moved category is still the same one", async () => {
    await prisma.category.update({ where: { id: sandwiches.id }, data: { nameAr: "اسم جديد", displayOrder: 9 } });
    assert.equal((await make()).category.nameAr, "اسم جديد");
});

test("a product stays in a category that was turned off, and can still be edited", async () => {
    const product = await make();
    await prisma.category.update({ where: { id: sandwiches.id }, data: { isActive: false } });
    const saved = await must(edit(product, { nameAr: "جديد", categoryId: sandwiches.id }));
    assert.deepEqual([saved.nameAr, saved.category.id, saved.category.isActive], ["جديد", sandwiches.id, false]);
});

// ---------- The list ----------

test("search finds both names and the SKU, and % and _ are plain characters", async () => {
    const liver = await make({ nameAr: "كبدة", nameEn: "Liver" });
    await make({ nameAr: "سجق" });
    await make({ nameAr: "خصم 50%", nameEn: "a_b" });
    const find = (search) => names(`?search=${encodeURIComponent(search)}`);
    assert.deepEqual(await find("كبد"), ["كبدة"]);
    assert.deepEqual(await find("lIVe"), ["كبدة"]);
    assert.deepEqual(await find(liver.sku.toLowerCase()), ["كبدة"]);
    assert.deepEqual(await find("سجق"), ["سجق"]);
    assert.deepEqual(await find("%"), ["خصم 50%"]);
    assert.deepEqual(await find("_"), ["خصم 50%"]);
    assert.deepEqual(await find("\\"), []);
    assert.deepEqual(await find("nothing"), []);
});

test("filters work together, and the total counts only what matches", async () => {
    for (let index = 0; index < 12; index++) await make({ nameAr: `كبدة ${index}`, isAvailable: index % 2 === 0 });
    await make({ nameAr: "كبدة جانبية", categoryId: sides.id, isAvailable: true });
    const query = `?categoryId=${sandwiches.id}&availability=available&search=${encodeURIComponent("كبدة")}`;
    const first = await list(`${query}&limit=4`);
    assert.deepEqual(first.pagination, { page: 1, limit: 4, total: 6, totalPages: 2, hasNextPage: true, hasPreviousPage: false });
    const second = await list(`${query}&limit=4&page=2`);
    assert.equal(second.data.length, 2);
    assert.equal(new Set([...first.data, ...second.data].map(({ id }) => id)).size, 6);
    assert.equal((await list("?availability=unavailable")).pagination.total, 6);
    assert.deepEqual((await list("?page=9")).data, []);
    assert.equal((await list("?page=9")).pagination.total, 13);
});

test("a published product in a category that is off is unavailable, before counting and paging", async () => {
    const off = await addCategory("off", "واقف", "Off", { displayOrder: 5 });
    await addProduct(sandwiches, { slug: "on", nameAr: "شغال", basePrice: 10, discountPercent: 10 });
    for (const slug of ["a", "b", "c"]) await addProduct(off, { slug, nameAr: slug, basePrice: 10, discountPercent: 10 });
    // Not on sale yet, so its own switch is all there is to say
    await addProduct(off, { slug: "draft", nameAr: "مسودة", basePrice: 10, status: "DRAFT" });
    const show = async (query) => (await names(query)).sort();
    assert.deepEqual(await show("?availability=available"), ["a", "b", "c", "شغال", "مسودة"].sort());

    await prisma.category.update({ where: { id: off.id }, data: { isActive: false } });
    assert.deepEqual(await show("?availability=available"), ["شغال", "مسودة"].sort());
    assert.deepEqual(await show("?availability=unavailable"), ["a", "b", "c"]);
    assert.deepEqual(await show("?type=discounts&availability=available"), ["شغال"]);
    const page = await list("?type=discounts&availability=unavailable&limit=2&page=2");
    assert.deepEqual([page.data.length, page.pagination.total, page.pagination.totalPages], [1, 3, 2]);
    // The admin's own switch stays, and the row says why
    assert.deepEqual([page.data[0].isAvailable, page.data[0].category.isActive], [true, false]);
});

test("the type filter splits the list, and a discount is on top of the type", async () => {
    const combos = await addCategory("combos", "كومبو", "Combos", { displayOrder: 4 });
    const rice = await addProduct(sandwiches, { slug: "rice", nameAr: "رز", basePrice: 60, discountPercent: 10 });
    await addProduct(sandwiches, { slug: "liver", nameAr: "كبدة", variants: { a: { nameAr: "بلدي", price: 40 } } });
    await addProduct(sides, { slug: "kilo", nameAr: "كيلو كفتة", pricingType: "WEIGHT", basePrice: 300 });
    // An add-on is one wherever it is, and its category alone doesn't make a product one
    await addProduct(sandwiches, { slug: "tahini", nameAr: "طحينة", basePrice: 5, isAddon: true });
    await addProduct(sides, { slug: "fries", nameAr: "بطاطس", basePrice: 20, isAddon: true, discountPercent: 5, discountEndsAt: new Date("2020-01-01") });
    // One without items yet, and an old one outside the combos category
    await addProduct(combos, { slug: "empty", nameAr: "كومبو فاضي", basePrice: 90 });
    const old = await addProduct(sandwiches, { slug: "old", nameAr: "كومبو قديم", basePrice: 90 });
    await prisma.comboItem.create({ data: { comboId: old.id, productId: rice.id, quantity: 2 } });
    await addProduct(sandwiches, { slug: "gone", nameAr: "مؤرشف", basePrice: 5, status: "ARCHIVED", discountPercent: 5 });

    const show = async (query) => (await names(query)).sort();
    const expected = {
        products: ["رز", "كبدة", "كيلو كفتة"],
        extras: ["بطاطس", "طحينة"],
        combos: ["كومبو فاضي", "كومبو قديم"],
        discounts: ["بطاطس", "رز"],
    };
    for (const [type, rows] of Object.entries(expected)) assert.deepEqual(await show(`?type=${type}`), rows.sort(), type);
    // The kind each row says is the kind it was filtered by
    for (const { kind } of (await list("?type=combos")).data) assert.equal(kind, "COMBO");
    for (const { kind } of (await list("?type=extras")).data) assert.equal(kind, "ADDON");
    // Every product is in exactly one of the first three
    const split = [...expected.products, ...expected.extras, ...expected.combos];
    assert.deepEqual(await show(""), split.sort());

    // With the other filters and the pages
    const query = `?type=combos&search=${encodeURIComponent("كومبو")}`;
    assert.deepEqual(await show(`${query}&categoryId=${combos.id}`), ["كومبو فاضي"]);
    assert.deepEqual(await show(`?type=products&search=${encodeURIComponent("كومبو")}`), []);
    const { data, pagination } = await list(`${query}&availability=available&limit=1&page=2`);
    assert.deepEqual([data.length, pagination.total, pagination.totalPages], [1, 2, 2]);
});

test("the order is the customer's order, and ties don't move between pages", async () => {
    await make({ nameAr: "side", categoryId: sides.id });
    await make({ nameAr: "second" });
    await make({ nameAr: "first" });
    assert.deepEqual(await names(), ["first", "second", "side"]);

    await prisma.product.deleteMany();
    // From before the numbers were places, all the same
    for (let index = 0; index < 7; index++) await addProduct(sandwiches, { slug: `old-${index}`, nameAr: "قديم", basePrice: 5 });
    const pages = await Promise.all([1, 2, 3].map((page) => list(`?limit=3&page=${page}`)));
    const ids = pages.flatMap(({ data }) => data.map(({ id }) => id));
    assert.deepEqual(ids, [...ids].sort());
    assert.equal(new Set(ids).size, 7);
    assert.deepEqual(pages.flatMap(({ data }) => data.map(({ displayOrder }) => displayOrder)), [1, 2, 3, 4, 5, 6, 7]);
});

test("the number is the product's real place, and the others make room", async () => {
    // Old products, all with 0
    const old = [];
    for (const nameAr of ["أ", "ب", "ج", "د"]) old.push(await addProduct(sandwiches, { id: `p-${old.length}`, slug: `old-${old.length}`, nameAr, basePrice: 5 }));
    await addProduct(sandwiches, { id: "p-00", slug: "gone", nameAr: "مؤرشف", basePrice: 5, status: "ARCHIVED" });
    await addProduct(sides, { slug: "side", nameAr: "جانبي", basePrice: 5 });
    const places = async () => (await list(`?categoryId=${sandwiches.id}`)).data.map(({ nameAr, displayOrder }) => `${displayOrder} ${nameAr}`);
    const before = await open(old[1].id);
    assert.equal(before.displayOrder, 2);

    // A new one is first, unless another place is typed
    const first = await make({ nameAr: "جديد" });
    assert.equal(first.displayOrder, 1);
    assert.deepEqual(await places(), ["1 جديد", "2 أ", "3 ب", "4 ج", "5 د"]);
    assert.equal((await make({ nameAr: "رابع", displayOrder: 4 })).displayOrder, 4);
    assert.deepEqual(await places(), ["1 جديد", "2 أ", "3 ب", "4 رابع", "5 ج", "6 د"]);

    // Up, down, and past the end. The customer sees the same order
    let moved = await must(edit(await open(old[3].id), { displayOrder: 1 }));
    assert.deepEqual(await places(), ["1 د", "2 جديد", "3 أ", "4 ب", "5 رابع", "6 ج"]);
    moved = await must(edit(moved, { displayOrder: 3 }));
    assert.deepEqual(await places(), ["1 جديد", "2 أ", "3 د", "4 ب", "5 رابع", "6 ج"]);
    moved = await must(edit(moved, { displayOrder: 99 }));
    assert.equal(moved.displayOrder, 6);
    assert.deepEqual((await getMenu()).products.map(({ nameAr }) => nameAr), ["أ", "ب", "ج", "د", "جانبي"]);

    // Its neighbours moved, but a form opened on one of them before can still be saved, and doesn't move it back
    assert.equal((await must(edit(before, { nameAr: "بب" }))).displayOrder, 3);

    // In another category it keeps its number when there is room for it
    const there = await must(edit(first, { categoryId: sides.id }));
    assert.deepEqual([there.category.id, there.displayOrder], [sides.id, 1]);
    assert.equal((await open(old[0].id)).displayOrder, 1);
    assert.equal((await must(edit(await open(old[2].id), { categoryId: sides.id }))).displayOrder, 3);

    // All at once, nobody shares a place
    await Promise.all([1, 2, 3, 4].map((place) => make({ nameAr: `معًا ${place}`, displayOrder: 1 })));
    assert.deepEqual((await list(`?categoryId=${sandwiches.id}`)).data.map(({ displayOrder }) => displayOrder), [1, 2, 3, 4, 5, 6, 7, 8]);
});

test("a bad query names the field", async () => {
    for (const [query, field] of [["?page=0", "page"], ["?limit=101", "limit"], ["?availability=all", "availability"], ["?type=drinks", "type"], [`?search=${"a".repeat(101)}`, "search"], ["?categoryId=", "categoryId"]]) {
        const { status, data } = await adminProducts("GET", query, { headers: admin.bearer });
        assert.equal(status, 400, query);
        assert.deepEqual(Object.keys(data.fields), [field]);
    }
});

test("choices are listed in order without the archived ones, and unknown prices stay null", async () => {
    await addProduct(sandwiches, {
        slug: "burger", nameAr: "برجر",
        variants: { a: { nameAr: "بلدي", price: 40 }, b: { nameAr: "فينو", price: null, priceVerified: false }, c: { nameAr: "قديم", archivedAt: new Date() } },
    });
    const [{ variants, basePrice, kind, canChangeKind }] = (await list()).data;
    assert.deepEqual(variants.map(({ nameAr, price, priceVerified }) => [nameAr, price, priceVerified]), [["بلدي", "40.00", true], ["فينو", null, false]]);
    assert.deepEqual([basePrice, kind, canChangeKind], [null, "OTHER", false]);
});

// ---------- Editing ----------

test("a rename or a move keeps the SKU and the slug", async () => {
    const product = await make({ nameEn: "Liver" });
    const saved = await must(edit(product, { nameEn: "Sausage", categoryId: sides.id }));
    assert.deepEqual([saved.sku, saved.slug, saved.nameEn, saved.category.id], [product.sku, "liver", "Sausage", sides.id]);
});

test("fields that aren't sent stay, and empty ones are cleared", async () => {
    const product = await make({ nameEn: "Liver", descriptionEn: "Tasty", imageUrl: "/images/products/burger.jpg", basePrice: "10", isAvailable: true });
    const same = await must(edit(product, {}));
    assert.deepEqual({ ...same, updatedAt: null }, { ...product, updatedAt: null });
    const cleared = await must(edit(same, { nameEn: "", descriptionEn: "", imageUrl: "", basePrice: "" }));
    assert.deepEqual([cleared.nameEn, cleared.descriptionEn, cleared.imageUrl, cleared.basePrice], [null, null, null, null]);
    assert.deepEqual([cleared.isAvailable, cleared.displayOrder], [true, 1]);
});

test("an old copy is refused, on edits and on every action", async () => {
    const old = await make({ basePrice: "10" });
    await new Promise((resolve) => setTimeout(resolve, 5));
    const current = await must(edit(old, { basePrice: "20" }));
    await refused(edit(old, { nameAr: "قديم" }), "PRODUCT_CHANGED");
    // The admin saw 10, so this must not confirm 20
    for (const action of ["verify-price", "publish", "archive"]) await refused(act(action, old), "PRODUCT_CHANGED");
    assert.deepEqual(await open(old.id), current);
});

test("when two edits of the same copy arrive together, one wins", async () => {
    const product = await make();
    const results = await Promise.all(["a", "b"].map((nameAr) => edit(product, { nameAr })));
    assert.deepEqual(results.map(({ status }) => status).sort(), [200, 409]);
});

test("a missing product, a bad id and a bad date", async () => {
    const product = await make();
    assert.equal((await adminProduct("GET", "gone", { headers: admin.bearer })).status, 404);
    assert.equal((await edit({ ...product, id: "gone" }, {})).status, 404);
    assert.equal((await act("archive", { ...product, id: "gone" })).status, 404);
    assert.equal((await adminProduct("GET", "a\u0000", { headers: admin.bearer })).status, 400);
    for (const updatedAt of [undefined, "today", "0000-01-01T00:00:00Z"]) {
        assert.equal((await edit({ ...product, updatedAt }, {})).status, 400);
        assert.equal((await act("publish", { ...product, updatedAt })).status, 400);
    }
});

test("a new price loses the confirmation, the same price keeps it", async () => {
    let product = await must(act("verify-price", await make({ basePrice: "10" })));
    assert.equal(product.priceVerified, true);
    product = await must(edit(product, { basePrice: "10.00", nameAr: "جديد" }));
    assert.equal(product.priceVerified, true);
    product = await must(edit(product, { basePrice: "11" }));
    assert.deepEqual([product.basePrice, product.priceVerified], ["11.00", false]);
});

test("a price with piasters from before the rule survives every other edit", async () => {
    for (const priceVerified of [true, false]) {
        const { id } = await addProduct(sandwiches, { slug: `old-${priceVerified}`, nameAr: "قديم", basePrice: 91.75, priceVerified });
        const before = await open(id);
        let product = await must(edit(before, { nameAr: "جديد", nameEn: "New", descriptionAr: "وصف", categoryId: sides.id, isFeatured: true }));
        assert.deepEqual([product.nameAr, product.category.id], ["جديد", sides.id]);
        product = await open(id);
        const kept = ({ id, sku, slug, status, basePrice, priceVerified }) => ({ id, sku, slug, status, basePrice, priceVerified });
        assert.deepEqual(kept(product), kept(before));
        assert.deepEqual([product.basePrice, product.priceVerified, product.status], ["91.75", priceVerified, "PUBLISHED"]);

        // The API doesn't take a sent fraction, not even the saved one, and no "original price" from the client helps
        for (const basePrice of ["91.75", "91.80", "0", "-5"]) {
            assert.equal((await edit(product, { nameAr: "لا", basePrice, savedPrice: basePrice })).status, 400, basePrice);
        }
        await refused(edit(before, { nameAr: "نسخة قديمة" }), "PRODUCT_CHANGED");
        assert.deepEqual(await open(id), product);

        const whole = await must(edit(product, { basePrice: "92" }));
        assert.deepEqual([whole.basePrice, whole.priceVerified], ["92.00", false]);
        const cleared = await must(edit(whole, { basePrice: "" }));
        assert.deepEqual([cleared.basePrice, cleared.priceVerified], [null, false]);
    }
});

test("choices keep their old prices when the product's details change", async () => {
    const { id } = await addProduct(sandwiches, { slug: "old-choices", nameAr: "قديم", variants: { a: { nameAr: "بلدي", price: 40.5 }, b: { nameAr: "فينو", price: 35.25, priceVerified: false } } });
    const { variants } = await open(id);
    const saved = await must(edit(await open(id), { nameAr: "جديد" }));
    assert.deepEqual(saved.variants, variants);
    assert.deepEqual(variants.map(({ price }) => price), ["40.50", "35.25"]);
});

test("the kind can change only while nothing depends on it", async () => {
    const product = await must(edit(await must(act("verify-price", await make({ basePrice: "10" }))), { kind: "SANDWICH" }));
    assert.deepEqual([product.kind, product.basePrice, product.priceVerified], ["SANDWICH", null, false]);
    await must(edit(product, { kind: "WEIGHT", basePrice: "200" }));

    const burger = await addProduct(sandwiches, { slug: "burger", nameAr: "برجر", status: "DRAFT", variants: { a: { nameAr: "بلدي", price: 40 } } });
    await refused(edit(await open(burger.id), { kind: "FIXED" }), "PRODUCT_KIND_LOCKED");
    const live = await publish(await make({ basePrice: "10" }));
    await refused(edit(live, { kind: "WEIGHT" }), "PRODUCT_KIND_LOCKED");
});

test("an edit leaves choices, extras, combos, discounts and odd old data alone", async () => {
    const tahini = await addProduct(sides, { slug: "tahini", nameAr: "طحينة", basePrice: 5, isAddon: true });
    const burger = await addProduct(sandwiches, {
        slug: "burger", nameAr: "برجر", variantType: "SIZE", discountPercent: 20, imageUrl: "https://old.example/a.jpg",
        variants: { a: { nameAr: "وسط", price: 40 } }, extras: [tahini],
    });
    const combo = await addProduct(sandwiches, { slug: "combo", nameAr: "كومبو", basePrice: 90 });
    await prisma.comboItem.create({ data: { comboId: combo.id, productId: burger.id, variantId: burger.a } });
    const read = () => prisma.product.findUnique({ where: { id: burger.id }, include: { variants: true, allowedExtras: true, inCombos: true } });
    const saved = await read();

    const shown = await open(burger.id);
    await must(edit(shown, { nameAr: "برجر جديد", kind: shown.kind, basePrice: "" }));
    const now = await read();
    assert.deepEqual({ ...now, updatedAt: null }, { ...saved, nameAr: "برجر جديد", updatedAt: null });
});

// ---------- Confirming, publishing and archiving ----------

test("a price must exist before it is confirmed, and be confirmed before publishing", async () => {
    const empty = await make();
    await refused(act("verify-price", empty), "PRODUCT_PRICE_MISSING");
    await refused(act("publish", empty), "PRODUCT_NOT_READY");
    const priced = await make({ basePrice: "10", isAvailable: true });
    await refused(act("publish", priced), "PRODUCT_NOT_READY");
    const verified = await must(act("verify-price", priced));
    assert.deepEqual([verified.priceVerified, verified.status], [true, "DRAFT"]);
    const live = await must(act("publish", verified));
    assert.deepEqual([live.status, live.isAvailable], ["PUBLISHED", true]);
    // An old free product
    const free = await addProduct(sides, { slug: "free", nameAr: "مجاني", basePrice: 0, status: "DRAFT" });
    await refused(act("publish", await open(free.id)), "PRODUCT_NOT_READY");
});

test("a product with choices is confirmed and published only when every choice on sale has a price", async () => {
    const empty = await make({ kind: "SANDWICH" });
    await refused(act("verify-price", empty), "PRODUCT_PRICE_MISSING");
    await refused(act("publish", empty), "PRODUCT_NOT_READY");
    const add = (slug, variants) => addProduct(sandwiches, { slug, nameAr: slug, status: "DRAFT", variants });
    for (const [slug, b] of [["unknown", { price: null }], ["free", { price: 0 }]]) {
        const { id } = await add(slug, { a: { nameAr: "بلدي", price: 40 }, b: { nameAr: "فينو", priceVerified: false, ...b } });
        await refused(act("verify-price", await open(id)), "PRODUCT_PRICE_MISSING");
        await refused(act("publish", await open(id)), "PRODUCT_NOT_READY");
    }
    const { id } = await add("ready", {
        a: { nameAr: "بلدي", price: 40, priceVerified: false },
        b: { nameAr: "فينو", price: 30, priceVerified: false, isAvailable: false },
        c: { nameAr: "شامي", price: null, priceVerified: false, isAvailable: false },
    });
    await refused(act("publish", await open(id)), "PRODUCT_NOT_READY");
    const verified = await must(act("verify-price", await open(id)));
    // The ones that aren't on sale weren't part of it
    assert.deepEqual(verified.variants.map(({ priceVerified }) => priceVerified), [true, false, false]);
    assert.equal((await must(act("publish", verified))).status, "PUBLISHED");
});

test("nothing is published into an inactive category", async () => {
    const product = await must(act("verify-price", await make({ basePrice: "10" })));
    await prisma.category.update({ where: { id: sandwiches.id }, data: { isActive: false } });
    await refused(act("publish", product), "CATEGORY_UNAVAILABLE");
});

test("an archived product leaves the list, stays in old orders and can't change again", async () => {
    const product = await publish(await make({ basePrice: "10" }));
    const { id: customerId } = await signUp();
    const order = await addOrder(customerId, {
        items: { create: { productId: product.id, productNameAr: "كبدة", categoryNameAr: "السندوتشات", quantity: 1, unitPrice: 10, lineTotal: 10 } },
    });
    const item = () => prisma.orderItem.findFirst({ where: { orderId: order.id } });
    const saved = await item();

    const archived = await must(act("archive", product));
    assert.equal(archived.status, "ARCHIVED");
    assert.deepEqual((await list()).data, []);
    assert.equal((await list()).pagination.total, 0);
    assert.equal((await open(product.id)).status, "ARCHIVED");
    assert.deepEqual(await item(), saved);
    await refused(edit(archived, { nameAr: "رجوع" }), "PRODUCT_ARCHIVED");
    for (const action of ["verify-price", "publish", "archive"]) await refused(act(action, archived), "PRODUCT_ARCHIVED");
});

test("a product inside a live combo can't be archived, one offered as an extra can", async () => {
    const tahini = await addProduct(sides, { slug: "tahini", nameAr: "طحينة", basePrice: 5, isAddon: true });
    const burger = await addProduct(sandwiches, { slug: "burger", nameAr: "برجر", basePrice: 50, extras: [tahini] });
    const combo = await addProduct(sandwiches, { slug: "combo", nameAr: "كومبو", basePrice: 90 });
    await prisma.comboItem.create({ data: { comboId: combo.id, productId: burger.id } });

    await refused(act("archive", await open(burger.id)), "PRODUCT_IN_COMBO");
    await must(act("archive", await open(combo.id)));
    const extra = await open(tahini.id);
    assert.equal(extra.extraForCount, 1);
    await must(act("archive", extra));
    // The link is kept, the customer just doesn't see the extra
    assert.equal(await prisma.productExtra.count(), 1);
    assert.deepEqual((await getMenu()).products.find(({ slug }) => slug === "burger").extras, []);
    await must(act("archive", await open(burger.id)));
});

// ---------- What the customer sees ----------

test("a product reaches the menu and checkout only when everything is ready", async () => {
    const menu = async () => (await getMenu()).products.map(({ slug, basePrice }) => [slug, basePrice]);
    const checkout = async () => (await getCheckoutProducts(["liver"]))[0];
    let product = await make({ nameEn: "Liver", basePrice: "45", isAvailable: true });
    assert.deepEqual(await menu(), []);
    assert.equal((await checkout()).isAvailable, false);

    product = await publish(product);
    assert.deepEqual(await menu(), [["liver", 45]]);
    assert.equal((await checkout()).isAvailable, true);

    // A new price is hidden until someone confirms it
    product = await must(edit(product, { basePrice: "50" }));
    assert.deepEqual(await menu(), [["liver", null]]);
    assert.equal((await checkout()).priceVerified, false);
    product = await must(act("verify-price", product));
    assert.deepEqual(await menu(), [["liver", 50]]);

    product = await must(edit(product, { categoryId: sides.id }));
    assert.deepEqual((await getMenu()).categories.map(({ slug }) => slug), ["sides"]);

    product = await must(edit(product, { isAvailable: false }));
    assert.deepEqual(await menu(), []);
    product = await must(edit(product, { isAvailable: true }));
    await must(act("archive", product));
    assert.deepEqual(await menu(), []);
    assert.equal((await checkout()).isAvailable, false);
});

test("every saved change refreshes the customer menu, a refused one doesn't", async () => {
    let product = await make({ basePrice: "10" });
    const count = () => globalThis.revalidatedTags.length;
    assert.equal(count(), 1);
    product = await must(edit(product, { nameAr: "جديد" }));
    product = await publish(product);
    assert.equal(count(), 4);
    await refused(act("publish", { ...product, updatedAt: "2020-01-01T00:00:00Z" }), "PRODUCT_CHANGED");
    assert.equal(count(), 4);
    await must(act("archive", product));
    assert.equal(count(), 5);
});

test("a database failure gives a plain 500", async (t) => {
    t.mock.method(console, "error", () => {});
    await prisma.$executeRaw`ALTER TABLE "Product" RENAME TO "Broken"`;
    const results = [await adminProducts("GET", "", { headers: admin.bearer }), await create(draft())];
    await prisma.$executeRaw`ALTER TABLE "Broken" RENAME TO "Product"`;
    for (const { status, data } of results) assert.deepEqual([status, data], [500, { error: "Something went wrong" }]);
});
