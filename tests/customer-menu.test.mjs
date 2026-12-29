import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { after, before, beforeEach, test } from "node:test";
import { promisify } from "node:util";
import { adminCategories, prisma, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const { getCategories, getProducts } = await load(
    "app/[locale]/(customer)/products/_services/product.service.ts",
);

let admin;

const add = (slug, data = {}) => prisma.category.create({ data: { slug, nameAr: slug, ...data } });
const shownSlugs = async () => (await getCategories()).map(({ slug }) => slug);

// The variables are set here, so the script can't reach the database in .env
const addSamples = () =>
    promisify(execFile)(process.execPath, ["prisma/sample-categories.mjs"], {
        env: { ...process.env, DOTENV_CONFIG_PATH: "no-env-file" },
    });

before(async () => {
    admin = await signUp({ role: "admin" });
});
beforeEach(async () => {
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
