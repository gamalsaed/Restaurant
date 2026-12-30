import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs";
import { after, before, beforeEach, test } from "node:test";
import { promisify } from "node:util";
import { adminCategories, prisma, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const products = "app/[locale]/(customer)/products";
const { getCategories, getHiddenProducts, getProducts } = await load(`${products}/_services/product.service.ts`);
const { generateStaticParams } = await load(`${products}/[slug]/page.tsx`);

let admin;

// Seed actual published rows in the isolated database. The category seed only creates categories.
const counts = { combos: 4, kebda: 5, hawawshi: 3, sandwiches: 5, plates: 5, pasta: 4, "by-kilo": 3, sides: 5 };
async function addProducts({ id, slug }) {
    if (!counts[slug]) return;
    await prisma.product.createMany({
        data: Array.from({ length: counts[slug] }, (_, i) => ({
            categoryId: id, slug: slug + "-" + i, sku: slug + "-" + i, nameAr: slug,
            status: "PUBLISHED", isAvailable: true, priceVerified: true, basePrice: 50,
        })),
        skipDuplicates: true,
    });
}
async function add(slug, data = {}) {
    const category = await prisma.category.create({ data: { slug, nameAr: slug, ...data } });
    await addProducts(category);
    return category;
}
const shownSlugs = async () => (await getCategories()).map(({ slug }) => slug);

// The variables are set here, so the script can't reach the database in .env
const addSamples = async () => {
    await promisify(execFile)(process.execPath, ["prisma/sample-categories.mjs"], {
        env: { ...process.env, DOTENV_CONFIG_PATH: "no-env-file" },
    });
    for (const category of await prisma.category.findMany()) await addProducts(category);
};

before(async () => {
    admin = await signUp({ role: "admin" });
});
beforeEach(async () => {
    await prisma.product.deleteMany();
    await prisma.category.deleteMany();
    globalThis.revalidatedTags = [];
});
after(() => stop(prisma));

test("customers get only the public fields", async () => {
    await add("kebda", { nameAr: "الكبدة", nameEn: "Liver", displayOrder: 3 });
    assert.deepEqual(await getCategories(), [{ slug: "kebda", nameAr: "الكبدة", nameEn: "Liver" }]);
});

test("categories follow the admin order, then the oldest, then the id", async () => {
    const day = (value) => new Date(`2026-01-${value}T10:00:00Z`);
    await add("pasta", { id: "c", displayOrder: 1, createdAt: day("02") });
    await add("sides", { id: "b", displayOrder: 1, createdAt: day("02") });
    await add("plates", { id: "z", displayOrder: 1, createdAt: day("01") });
    await add("combos", { id: "y", displayOrder: 0, createdAt: day("03") });
    assert.deepEqual(await shownSlugs(), ["combos", "plates", "sides", "pasta"]);
});

test("an inactive category is hidden with its products", async () => {
    await add("kebda");
    await add("pasta", { isActive: false });
    assert.deepEqual(await shownSlugs(), ["kebda"]);

    const products = await getProducts();
    assert.ok(products.length > 0);
    assert.ok(products.every(({ category }) => category.slug === "kebda"));
});

test("a category with no products is hidden", async () => {
    await add("kebda");
    await add("drinks");
    assert.deepEqual(await shownSlugs(), ["kebda"]);
});

test("a rename from the admin reaches customers", async () => {
    const { id, updatedAt } = await add("kebda");
    const { status } = await adminCategories("PATCH", `?id=${id}`, {
        headers: admin.cookie,
        body: { nameAr: "كبدة وسجق", nameEn: "Liver and sausage", displayOrder: 0, updatedAt },
    });
    assert.equal(status, 200);
    assert.deepEqual(await getCategories(), [
        { slug: "kebda", nameAr: "كبدة وسجق", nameEn: "Liver and sausage" },
    ]);
});

test("the menu cache is cleared after a save, and only then", async () => {
    const body = { nameAr: "مشروبات", nameEn: "Drinks", displayOrder: 1 };
    const cleared = ["categories", { expire: 0 }];

    await adminCategories("POST", "", { body });
    await adminCategories("POST", "", { headers: admin.cookie, body: {} });
    assert.deepEqual(globalThis.revalidatedTags, []);

    const { data } = await adminCategories("POST", "", { headers: admin.cookie, body });
    assert.deepEqual(globalThis.revalidatedTags, [cleared]);

    const { id, updatedAt } = data.data;
    const edit = () =>
        adminCategories("PATCH", `?id=${id}`, { headers: admin.cookie, body: { ...body, nameAr: "عصاير", updatedAt } });
    assert.equal((await edit()).status, 200);
    assert.deepEqual(globalThis.revalidatedTags, [cleared, cleared]);

    // The second one has an old date, so nothing is saved
    assert.equal((await edit()).status, 409);
    assert.equal(globalThis.revalidatedTags.length, 2);
});

test("the sample categories cover every product and never replace an admin's changes", async () => {
    await add("kebda", { nameAr: "اسم الأدمن", displayOrder: 50 });
    const before = await prisma.category.findUnique({ where: { slug: "kebda" } });

    await addSamples();
    assert.deepEqual(await shownSlugs(), [
        "combos", "hawawshi", "sandwiches", "plates", "pasta", "by-kilo", "sides", "kebda",
    ]);
    assert.equal((await getProducts()).length, 34);
    assert.deepEqual(await prisma.category.findUnique({ where: { slug: "kebda" } }), before);

    await addSamples();
    assert.equal(await prisma.category.count(), 8);
});

const slugs = ["combos", "kebda", "hawawshi", "sandwiches", "plates", "pasta", "by-kilo", "sides"];

test("a new database starts with an empty menu, and the sample categories fill it", async () => {
    assert.deepEqual([await getProducts(), await getCategories()], [[], []]);
    // Reading the menu adds nothing by itself
    assert.equal(await prisma.category.count(), 0);

    await addSamples();
    const saved = await prisma.category.findMany({ orderBy: { displayOrder: "asc" } });
    assert.deepEqual(saved.map(({ slug, displayOrder, isActive }) => [slug, displayOrder, isActive]), slugs.map((slug, index) => [slug, index + 1, true]));
    assert.deepEqual(await shownSlugs(), slugs);
    const shown = await getProducts();
    assert.equal(shown.length, 34);
    for (const slug of slugs) assert.ok(shown.some(({ category }) => category.slug === slug), slug);
    assert.deepEqual(await getHiddenProducts(), []);
});

test("adding the samples again keeps the admin's names, order and hidden categories", async () => {
    await addSamples();
    const [first, second] = await prisma.category.findMany({ orderBy: { displayOrder: "asc" } });
    await prisma.category.update({ where: { id: first.id }, data: { nameAr: "اسم الأدمن", nameEn: null, displayOrder: 70 } });
    await prisma.category.update({ where: { id: second.id }, data: { isActive: false } });
    const old = await prisma.category.findMany({ orderBy: { id: "asc" } });

    await Promise.all([addSamples(), addSamples()]);
    assert.deepEqual(await prisma.category.findMany({ orderBy: { id: "asc" } }), old);
    assert.ok(!(await shownSlugs()).includes(second.slug));
    assert.ok((await getProducts()).every(({ category }) => category.slug !== second.slug));
});

test("the seed is the documented command, and nothing runs it by itself", async () => {
    const text = fs.readFileSync("prisma.config.ts", "utf8");
    assert.match(text, /seed: "node prisma\/sample-categories\.mjs"/);
    const { scripts } = JSON.parse(fs.readFileSync("package.json", "utf8"));
    assert.doesNotMatch(JSON.stringify(scripts), /seed|sample/);
});

test("the build gets one page to check even when no category is saved", async () => {
    assert.deepEqual(await generateStaticParams(), [{ slug: "__placeholder__" }]);
    await addSamples();
    const params = await generateStaticParams();
    assert.equal(params.length, 34);
    assert.ok(params.every(({ slug }) => slug !== "__placeholder__"));
});

test("a failed read is an error, never an empty menu", async () => {
    await addSamples();
    await prisma.$executeRaw`ALTER TABLE "Category" RENAME TO "Broken"`;
    const results = await Promise.allSettled([getProducts(), getHiddenProducts(), getCategories()]);
    await prisma.$executeRaw`ALTER TABLE "Broken" RENAME TO "Category"`;
    assert.deepEqual(results.map(({ status }) => status), ["rejected", "rejected", "rejected"]);
});

test("a category that is turned off hides its products from the cart, and brings them back later", async () => {
    await addSamples();
    const { getCartLines, getUnavailableItems } = await load("app/[locale]/(customer)/cart/_utils/cart.utils.ts");
    const item = (id, productSlug, variantId = null) => ({ id, productSlug, variantId, weightGrams: null, extraSlugs: [], customerNotes: null, quantity: 1 });
    const priced = (await getProducts()).filter(({ pricingType, basePrice }) => pricingType === "FIXED" && basePrice !== null);
    const hidden = priced.find(({ category }) => category.slug === "sides");
    const items = [item("1", hidden.slug), item("2", priced.find(({ category }) => category.slug !== "sides").slug), item("3", "deleted-product")];
    const check = async () => getUnavailableItems(items, getCartLines(items, await getProducts())).map(({ id }) => id);
    assert.deepEqual(await check(), ["3"]);

    const turn = (isActive) => prisma.category.update({ where: { slug: "sides" }, data: { isActive } });
    await turn(false);
    assert.deepEqual(await check(), ["1", "3"]);
    // The cart can still say what it was
    assert.ok((await getHiddenProducts()).some(({ slug }) => slug === hidden.slug));
    assert.ok((await getHiddenProducts()).every(({ category }) => category.slug === "sides"));
    await turn(true);
    assert.deepEqual(await check(), ["3"]);
});
