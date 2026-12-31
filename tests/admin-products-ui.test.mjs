import assert from "node:assert/strict";
import fs from "node:fs";
import { after, afterEach, beforeEach, test } from "node:test";
import { environmentManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { createElement as h, Suspense } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { addCategory, addProduct } from "./fixtures.mjs";
import { adminProduct, prisma, productAction, run, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const folder = "app/[locale]/(admin)/admin/menu";
// First, or Node gives the table a half loaded package that the dialog uses too
const { DataTable } = await load("shared/components/data-table/data-table.tsx");
const { AddProductLink } = await load(`${folder}/_components/add-product-link.tsx`);
const { ProductsManagement } = await load(`${folder}/_components/products-management.tsx`);
const { ProductEditor } = await load(`${folder}/_components/product-editor.tsx`);
const { ProductForm } = await load(`${folder}/_components/product-form.tsx`);
const { default: MenuPage } = await load(`${folder}/page.tsx`);
const { default: NewProductPage } = await load(`${folder}/new/page.tsx`);
const { extrasOptions, productActionOptions, productOptions, productsOptions, saveProductOptions } = await load(`${folder}/_hooks/use-products.ts`);
const { getFormValues, getPriceSummary, getProductHref, getProductsHref, getRequired, hasInput, moveItem, toProductsQuery } = await load(`${folder}/_utils/products.utils.ts`);
const { categoriesOptions } = await load("app/[locale]/(admin)/admin/categories/_hooks/use-categories.ts");
const { buildProductSchema } = await load("shared/_schemas/admin-products.schema.ts");

// No test may reach a real server
const realFetch = globalThis.fetch;
let requests;
let answer;
let client;
beforeEach(() => {
    requests = [];
    globalThis.fetch = async (url, options) => {
        requests.push({ url, ...options });
        return answer();
    };
    environmentManager.setIsServer(() => false);
    // Rendering must show the failure, not start a new load over it
    client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } });
});
afterEach(() => client.clear());
after(() => {
    globalThis.fetch = realFetch;
    return stop(prisma);
});

const messages = (locale) => JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)));
const render = (element, locale = "ar", searchParams = "") =>
    renderToStaticMarkup(
        h(NextIntlClientProvider, { locale, messages: messages(locale), timeZone: "UTC", onError: (error) => { throw error; } },
            h(QueryClientProvider, { client }, h(NuqsTestingAdapter, { searchParams }, element))),
    );
const props = { userId: "admin-1", currency: "EGP", combosCategory: null };
const category = { id: "c1", nameAr: "السندوتشات", nameEn: "Sandwiches", isActive: true };
const product = {
    id: "p1", sku: "PRD-0A1B2C3D", slug: "liver", nameAr: "كبدة", nameEn: "Liver", descriptionAr: null, descriptionEn: null,
    imageUrl: null, category, kind: "FIXED", pricingType: "FIXED", variantType: null, isAddon: false, basePrice: "45.50",
    priceVerified: false, variants: [], status: "DRAFT", isAvailable: true, isFeatured: false, displayOrder: 3,
    canChangeKind: true, extraForCount: 0, updatedAt: "2026-12-29T10:00:00.000Z", extras: [],
    discountPercent: null, discountStartsAt: null, discountEndsAt: null, comboStop: null, comboItems: [], comboEvent: null,
};
const extra = (id, data) => ({ id, nameAr: id, nameEn: null, price: "5.00", isReady: true, ...data });
const variant = (id, price, priceVerified = true) => ({ id, nameAr: id, nameEn: null, price, priceVerified, isAvailable: true });
const withVariants = (...variants) => ({ ...product, kind: "SANDWICH", pricingType: "VARIANT", variantType: "BREAD", basePrice: null, variants });
const page = (data, pagination) => ({
    success: true, data,
    pagination: { page: 1, limit: 10, total: data.length, totalPages: 1, hasNextPage: false, hasPreviousPage: false, ...pagination },
});
const query = (url = {}) => toProductsQuery({ page: 1, categoryId: null, availability: null, ...url });
const showCategories = (data = [category]) => client.setQueryData(categoriesOptions("admin-1").queryKey, { success: true, data });

function showList(data, { locale, searchParams, url, pagination } = {}) {
    client.setQueryData(productsOptions("admin-1", query(url)).queryKey, page(data, pagination));
    return render(h(ProductsManagement, props), locale, searchParams);
}
function showProduct(data, locale, extras = []) {
    showCategories();
    client.setQueryData(extrasOptions("admin-1").queryKey, { success: true, data: extras });
    client.setQueryData(productOptions("admin-1", data.id).queryKey, { success: true, data });
    return render(h(ProductEditor, { ...props, productId: data.id }), locale);
}
const button = (html, text) => [...html.matchAll(/<button[^>]*>.*?<\/button>/g)].map(([tag]) => tag).find((tag) => tag.includes(text));
const isOff = (tag) => /aria-disabled="true"|disabled=""/.test(tag);

test("the texts exist in both languages", () => {
    const keys = (value, path = "") =>
        typeof value === "string" ? [path] : Object.entries(value).flatMap(([key, child]) => keys(child, `${path}.${key}`));
    const [ar, en] = ["ar", "en"].map((locale) => messages(locale).Admin.Products);
    assert.deepEqual(keys(ar), keys(en));
});

test("only an active admin gets past the heading of the list and the new product", async () => {
    const find = (node) => {
        // The last one, the add link before it has nothing private
        if (Array.isArray(node)) return node.map(find).filter(Boolean).at(-1);
        if (!node?.props) return undefined;
        return node.type === Suspense ? node.props.children : find(node.props.children);
    };
    for (const Page of [MenuPage, NewProductPage]) {
        const { type } = find(await Page());
        const goesTo = (headers, href) => assert.rejects(run(headers, () => type({})), (error) => error.href === href);
        await goesTo({}, "/sign-in");
        for (const data of [{}, { role: "driver" }, { role: "admin", banned: true }, { role: "admin", archivedAt: new Date() }]) {
            await goesTo((await signUp(data)).cookie, "/not-allowed");
        }
        const { id, cookie } = await signUp({ role: "admin" });
        assert.deepEqual((await run(cookie, () => type({}))).props, { userId: id, currency: "EGP", ...(Page === NewProductPage && { combosCategory: null }) });
    }
});

// ---------- The list ----------

test("a row shows the product, and its link keeps the filters", () => {
    for (const [locale, texts] of [
        ["ar", ["كبدة", "Liver", "السندوتشات", "سعر ثابت", "45.50 ج.م", "يتطلب التحقق", "مسودة", "PRD-0A1B2C3D", "أسعار بانتظار التحقق"]],
        ["en", ["كبدة", "Liver", "Sandwiches", "Fixed price", "45.50 EGP", "Needs checking", "Draft"]],
    ]) {
        const html = showList([product], { locale });
        for (const text of texts) assert.ok(html.includes(text), text);
    }
    const html = showList([product], { searchParams: "?categoryId=c1&page=2", url: { categoryId: "c1", page: 2 } });
    assert.ok(html.includes("/admin/menu/p1?page=2&amp;categoryId=c1"));
    assert.ok(render(h(AddProductLink), "ar", "?categoryId=c1&page=2").includes("/admin/menu/new?page=2&amp;categoryId=c1"));
});

test("a draft is a faded row, a published product is a plain one", () => {
    // The columns, then the phone's card
    const [draft, live, hidden] = [product, { ...product, status: "PUBLISHED" }, { ...product, status: "PUBLISHED", isAvailable: false }].map((row) => {
        const body = showList([row], { locale: "en" }).split("<tbody")[1];
        return body.split("<tr").slice(1);
    });
    for (const part of draft) assert.ok(part.includes("bg-muted/60") && part.includes("Draft"));
    for (const part of [...live, ...hidden]) assert.ok(!part.includes("bg-muted/60") && !part.includes("Draft") && !part.includes(">Published<"));
    for (const part of hidden) assert.ok(part.includes("Unavailable"));
    for (const part of live) assert.ok(!part.includes("Unavailable"));
});

test("phones get a card for every row, other tables don't change", () => {
    const html = showList([product]);
    assert.equal(html.match(/<dl/g).length, 1);
    assert.match(html, /<thead[^>]*max-md:hidden/);
    const plain = render(h(DataTable, { data: [product], columns: [{ id: "sku", accessorKey: "sku", header: "SKU" }], getRowId: ({ id }) => id }));
    assert.ok(!plain.includes("md:hidden") && !plain.includes("<dl"));
});

test("prices: unknown is not zero, a range for choices, and kilos say so", () => {
    const show = (data) => showList([data], { locale: "en" });
    assert.ok(!show({ ...product, basePrice: null }).includes("EGP"));
    assert.ok(show(withVariants(variant("a", "40.00"), variant("b", "45.50"))).includes("40 – 45.50 EGP"));
    assert.ok(show({ ...product, kind: "WEIGHT", pricingType: "WEIGHT", basePrice: "200.00" }).includes("200 EGP / kg"));
    assert.ok(show(withVariants()).includes("No choices yet"));

    const isVerified = (data) => getPriceSummary(data).isVerified;
    assert.equal(isVerified({ ...product, priceVerified: true }), true);
    assert.equal(isVerified(withVariants()), false);
    assert.equal(isVerified(withVariants(variant("a", "40.00"), variant("b", null, false))), false);
    // Only what is on sale counts
    const isOff = { ...variant("b", "90.00", false), isAvailable: false };
    assert.equal(isVerified(withVariants(variant("a", "40.00"), isOff)), true);
    assert.ok(show(withVariants(variant("a", "40.00"), isOff)).includes(">40 EGP"));
    assert.ok(show(withVariants(isOff)).includes("90 EGP"));
    assert.ok(!show({ ...product, priceVerified: true }).includes("Needs checking"));
});

test("a discount has a column of its own, and says if it is on", () => {
    const past = "2020-01-01T10:00:00.000Z";
    const future = "2999-01-01T10:00:00.000Z";
    for (const [dates, en, ar] of [
        [{}, "20% off now", "خصم 20% ساري"],
        [{ discountStartsAt: future }, "20% off, not started", "خصم 20% لم يبدأ بعد"],
        [{ discountEndsAt: past }, "20% off, ended", "خصم 20% انتهى"],
    ]) {
        const discounted = { ...product, discountPercent: 20, ...dates };
        const html = showList([discounted], { locale: "en" });
        // In the row and in the phone's card, with the original price
        assert.equal(html.split(en).length - 1, 2, en);
        assert.ok(html.includes("45.50 EGP") && !/2999|2020/.test(html));
        assert.ok(showList([discounted], { locale: "ar" }).includes(ar), ar);
    }
    const plain = showList([product], { locale: "en" });
    // The column is there without a discount too, so the rows stay in line
    assert.match(plain, /<th[^>]*>Discount</);
    assert.ok(!plain.includes("% off"));
});

test("loading, empty, no matches, an empty page and a failure each have their own look", async () => {
    assert.match(render(h(ProductsManagement, props)), /aria-busy="true"/);
    assert.ok(showList([], { locale: "en" }).includes("No products yet"));
    assert.ok(showList([], { locale: "en", searchParams: "?availability=available", url: { availability: "available" } }).includes("No products match"));
    assert.ok(showList([], { locale: "en", searchParams: "?page=9", url: { page: 9 }, pagination: { page: 9, total: 3 } }).includes("no products on this page"));

    client.clear();
    answer = () => Response.json({ error: "private detail" }, { status: 403 });
    await client.prefetchQuery(productsOptions("admin-1", query()));
    const html = render(h(ProductsManagement, props), "en");
    assert.ok(html.includes("load the products") && !html.includes("private detail"));
});

test("a broken link still opens a list, and the filters survive the way there and back", () => {
    assert.equal(toProductsQuery({ page: 9e15, categoryId: null, availability: null }).page, 1);
    const url = { page: 2, categoryId: "c1", availability: "available" };
    assert.equal(getProductsHref(url), "/admin/menu?page=2&categoryId=c1&availability=available");
    assert.equal(getProductHref("a/b", url), "/admin/menu/a%2Fb?page=2&categoryId=c1&availability=available");
    assert.equal(getProductsHref({ page: 1, categoryId: null, availability: null }), "/admin/menu");
});

test("the type tabs show which one is open, and the type stays in the links", () => {
    for (const [locale, texts] of [["ar", ["الكل", "المنتجات", "الإضافات", "الكومبو", "الخصومات"]], ["en", ["All", "Products", "Extras", "Combos", "Discounts"]]]) {
        for (const [index, type] of [undefined, "products", "extras", "combos", "discounts"].entries()) {
            const html = showList([product], { locale, ...(type && { searchParams: `?type=${type}`, url: { type } }) });
            const tabs = [...html.matchAll(/<button[^>]*role="tab"[^>]*>.*?<\/button>/g)].map(([tab]) => tab);
            assert.equal(tabs.length, 5);
            tabs.forEach((tab, place) => {
                assert.ok(tab.includes(texts[place]), texts[place]);
                assert.equal(tab.includes('aria-selected="true"'), place === index);
            });
            // The list itself is there
            assert.ok(html.includes("PRD-0A1B2C3D"));
            assert.ok(html.includes(type ? `/admin/menu/p1?type=${type}` : "/admin/menu/p1\""));
        }
    }
    assert.ok(showList([], { locale: "en", searchParams: "?type=combos", url: { type: "combos" } }).includes("No products match"));
    // A type we don't have counts as all of them
    assert.ok(showList([product], { searchParams: "?type=drinks" }).includes("PRD-0A1B2C3D"));
});

test("the list is asked from our API with its filters, and accounts don't share it", async () => {
    answer = () => Response.json(page([product]));
    await client.fetchQuery(productsOptions("admin-1", toProductsQuery({ page: 2, categoryId: "c1", availability: "available" }, "a&b")));
    const url = new URL(requests[0].url, "http://localhost");
    assert.equal(url.pathname, "/api/admin/products");
    assert.deepEqual(Object.fromEntries(url.searchParams), { page: "2", limit: "10", search: "a&b", categoryId: "c1", availability: "available" });
    assert.equal(client.getQueryData(productsOptions("admin-2", query()).queryKey), undefined);
});

// ---------- The form ----------

test("the new product's form has a label for every field, in both languages", () => {
    showCategories([category, { ...category, id: "c2", isActive: false }]);
    for (const [locale, texts] of [
        ["ar", ["إضافة منتج", "الاسم بالعربية", "الوصف بالإنجليزية", "سندوتش", "بالكيلو", "حفظ كمسودة", "حفظ ونشر", "إلغاء", "إضافة اختيار جديد", "العودة للمنيو"]],
        ["en", ["Add product", "Arabic name", "English description", "Sandwich", "By the kilo", "Save as draft", "Save and publish", "Cancel", "Add a new choice", "Back to menu"]],
    ]) {
        const html = render(h(ProductEditor, props), locale);
        for (const text of texts) assert.ok(html.includes(text), text);
        assert.equal(html.match(/<h1/g).length, 1);
        const ids = [...html.matchAll(/<label[^>]* for="([^"]+)"/g)].map(([, id]) => id);
        assert.equal(new Set(ids).size, 10);
        for (const id of ids) assert.ok(html.includes(` id="${id}"`), id);
        assert.ok(!html.includes(messages(locale).Admin.Products.kinds.OTHER));
        // Nothing is typed yet, and there is nothing to archive
        for (const key of ["saveDraft", "publish"]) assert.ok(isOff(button(html, messages(locale).Admin.Products.Save[key])), key);
        assert.ok(!html.includes(messages(locale).Admin.Products.Actions.archive));
    }
});

test("no categories and failed categories are explained in the form", async () => {
    showCategories([{ ...category, isActive: false }]);
    const html = render(h(ProductEditor, props), "en");
    // One can be added right here, without leaving what was typed
    assert.ok(html.includes("There are no active categories") && button(html, "Add category"));
    showCategories();
    assert.ok(button(render(h(ProductEditor, props), "en"), "Add category"));
    client.clear();
    answer = () => Response.json({}, { status: 403 });
    await client.prefetchQuery(categoriesOptions("admin-1"));
    assert.ok(render(h(ProductEditor, props), "en").includes("load the categories"));
});

test("the saved values fill the form, an inactive category and locked kind included", () => {
    const html = showProduct({ ...product, category: { ...category, id: "off", isActive: false }, canChangeKind: false }, "en");
    assert.ok(html.includes("Edit Liver") && html.includes("PRD-0A1B2C3D") && html.includes("Price (EGP)"));
    assert.ok(html.includes("Sandwiches (inactive)"));
    assert.ok(html.includes("The type can&#x27;t change"));
    assert.ok(showProduct({ ...product, kind: "WEIGHT", pricingType: "WEIGHT" }, "en").includes("Price per kilo (EGP)"));
});

test("saved choices can be typed in, in both languages, and every field has a label", () => {
    const data = { ...withVariants(variant("بلدي", "40.00"), variant("فينو", null, false)), canChangeKind: false };
    for (const [locale, texts] of [["ar", ["أنواع العيش وأسعارها", "أرشفة بلدي", "نقل فينو لأعلى", "المطلوب قبل النشر: سعر فينو"]], ["en", ["Breads and their prices", "Archive بلدي", "Needed before publishing: price of فينو"]]]) {
        const html = showProduct(data, locale);
        for (const text of texts) assert.ok(html.includes(text), text);
        // The values are filled in the browser, so only the fields are here: three for each choice
        assert.equal(html.match(/name="variants\.\d\.(nameAr|nameEn|price)"/g).length, 6);
        for (const [, id] of html.matchAll(/<label[^>]* for="([^"]+)"/g)) assert.ok(html.includes(` id="${id}"`), id);
        assert.ok(isOff(button(html, messages(locale).Admin.Products.Save.publish)));
    }
    assert.ok(showProduct({ ...data, variantType: "SIZE", kind: "PLATE" }, "en").includes("Sizes and their prices"));
});

test("the usual breads are one click away, until the sandwich has them", () => {
    const bread = (html) => [...html.matchAll(/aria-label="Add (\w+) bread"/g)].map(([, name]) => name);
    const sandwichWith = (...names) => ({ ...withVariants(...names.map((name) => variant(name, "40.00"))), kind: "SANDWICH" });
    assert.deepEqual(bread(showProduct(sandwichWith(), "en")), ["Fino", "Kaiser", "Baladi"]);
    assert.deepEqual(bread(showProduct(sandwichWith("كيزر", "شامي"), "en")), ["Fino", "Baladi"]);
    assert.deepEqual(bread(showProduct({ ...sandwichWith(), kind: "PLATE", variantType: "SIZE" }, "en")), []);
});

test("a draft has two save buttons, and a published product has one", () => {
    const ready = showProduct(product, "en");
    // Nothing changed, so there is no draft to save. It can still be published as it is
    assert.ok(isOff(button(ready, "Save as draft")) && !isOff(button(ready, "Save and publish")));
    assert.ok(ready.includes("confirms the prices written here") && !button(ready, "Confirm price"));

    const unknown = showProduct({ ...product, basePrice: null }, "en");
    assert.ok(isOff(button(unknown, "Save and publish")) && unknown.includes("Needed before publishing: a valid price"));

    const live = showProduct({ ...product, status: "PUBLISHED", isAvailable: false }, "en");
    assert.ok(!button(live, "Save as draft") && !button(live, "Save and publish") && button(live, "Save changes") && button(live, "Archive product"));
    assert.ok(live.includes("customers won&#x27;t see it"));
    // Old prices nobody confirmed are confirmed on their own, and the exact price is there
    assert.ok(!isOff(button(live, "Confirm price: 45.50 EGP")));
    const choices = showProduct({ ...withVariants(variant("بلدي", "40.00", false), variant("فينو", "30.00")), status: "PUBLISHED" }, "en");
    assert.ok(button(choices, "Confirm these prices") && choices.includes("بلدي: 40 EGP") && !choices.includes("فينو: 30 EGP"));
    const gap = showProduct({ ...withVariants(variant("بلدي", null, false)), status: "PUBLISHED" }, "en");
    assert.ok(!button(gap, "Confirm these prices") && gap.includes("Something available has no price"));
});

test("extras show their price, and a linked one that isn't ready says so", () => {
    const tahini = extra("طحينة");
    const linked = { ...product, extras: [extra("مخلل", { isReady: false }), tahini] };
    const html = showProduct(linked, "en", [tahini, extra("جبنة", { price: "15.00" }), extra("p1")]);
    assert.ok(html.includes("Customers can&#x27;t get it now") && html.includes("15 EGP") && html.includes("Order of the extras"));
    assert.equal(html.match(/role="checkbox"/g).length, 3);
    // The chosen ones are moved by a handle
    for (const name of ["Move مخلل", "Move طحينة"]) assert.ok(html.includes(`aria-label="${name}"`), name);
    assert.ok(!html.includes('aria-label="Move جبنة"'));
    assert.deepEqual([moveItem(["a", "b", "c"], 0, 2), moveItem(["a", "b", "c"], 2, 0)], [["b", "c", "a"], ["c", "a", "b"]]);
    // Each one can be changed from here, and a new one added
    for (const name of ["Edit مخلل", "Edit طحينة", "Edit جبنة"]) assert.ok(html.includes(`aria-label="${name}"`), name);
    assert.ok(button(html, "New extra"));
    // The list knows a newer price than the opened product
    const renamed = showProduct(linked, "en", [extra("طحينة", { nameAr: "طحينة سايحة", price: "7.00" })]);
    assert.ok(renamed.includes("طحينة سايحة") && renamed.includes("7 EGP"));
    assert.ok(button(showProduct(product, "en"), "New extra"));
    assert.ok(showProduct(product, "en").includes("no published add-ons"));
    assert.ok(!showProduct({ ...product, kind: "ADDON", isAddon: true }, "en", [tahini]).includes("Order of the extras"));
});

test("a draft can be saved after the first real input", () => {
    const empty = getFormValues();
    const row = { nameAr: "", nameEn: "", price: "", isAvailable: true };
    // A new product is on sale unless the admin says otherwise. A saved one keeps what it has
    assert.deepEqual([empty.isAvailable, getFormValues({ ...product, isAvailable: false }).isAvailable], [true, false]);
    for (const change of [{}, { nameAr: "  " }, { kind: "PLATE" }, { variants: [row] }]) assert.equal(hasInput({ ...empty, ...change }), false);
    for (const change of [{ nameEn: "a" }, { basePrice: "5" }, { categoryId: "c1" }, { variants: [{ ...row, price: "5" }] }, { extraIds: ["x"] }, { descriptionAr: "وصف" }]) {
        assert.equal(hasInput({ ...empty, ...change }), true, JSON.stringify(change));
    }
    assert.equal(hasInput(getFormValues(product), product), false);
    assert.equal(hasInput({ ...getFormValues(product), kind: "WEIGHT" }, product), true);
});

test("publishing waits for exactly what is missing", () => {
    const check = (values, saved, isCategoryActive = true) => {
        const issues = buildProductSchema({}, saved?.imageUrl, saved?.basePrice, saved?.variants).safeParse(values).error?.issues ?? [];
        return getRequired(values, issues.map(({ path }) => path), isCategoryActive, saved).map(({ field, index }) => (index === undefined ? field : `${field} ${index}`));
    };
    const empty = getFormValues();
    const row = (nameAr, price, isAvailable = true) => ({ nameAr, nameEn: "", price, isAvailable });
    const named = { ...empty, nameAr: "كبدة", categoryId: "c1" };
    assert.deepEqual(check(empty, undefined, false), ["nameAr", "categoryId", "choice"]);
    assert.deepEqual(check({ ...named, variants: [row("بلدي", ""), row("", "10"), row("فينو", "45.5"), row("شامي", "", false)] }), ["choiceName 1", "choicePrice 2", "choicePrice 0"]);
    assert.deepEqual(check({ ...named, variants: [row("بلدي", "40", false)] }), ["choice"]);
    assert.deepEqual(check({ ...named, variants: [row("بلدي", "40"), row("فينو", "", false)] }), []);
    for (const kind of ["FIXED", "ADDON", "WEIGHT"]) {
        assert.deepEqual(check({ ...named, kind }), ["basePrice"]);
        assert.deepEqual(check({ ...named, kind, basePrice: "٤٠" }), []);
    }

    // On a published product an old unknown price doesn't block, a new gap does
    const live = { ...withVariants(variant("a", null, false), variant("b", "40.00")), status: "PUBLISHED" };
    const values = getFormValues(live);
    assert.deepEqual(check(values, live), []);
    assert.deepEqual(check({ ...values, variants: values.variants.map((choice) => ({ ...choice, price: "" })) }, live), ["choicePrice 1"]);
    assert.deepEqual(check({ ...values, variants: values.variants.map((choice) => ({ ...choice, isAvailable: false })) }, live), ["choice"]);
});

test("an archived, missing or failed product has no form", async () => {
    const archived = showProduct({ ...product, status: "ARCHIVED" }, "en");
    assert.ok(archived.includes("can&#x27;t be edited") && !archived.includes("<form"));
    for (const [status, text, canRetry] of [[404, "no longer exists", false], [403, "no longer have access", false], [500, "load the product", true]]) {
        client.clear();
        answer = () => Response.json({ error: "private detail" }, { status });
        await client.prefetchQuery({ ...productOptions("admin-1", "p1"), retryDelay: 0, gcTime: 1000 });
        const html = render(h(ProductEditor, { ...props, productId: "p1" }), "en");
        assert.ok(html.includes(text), text);
        assert.ok(!html.includes("<form") && !html.includes("private detail"));
        assert.equal(Boolean(button(html, "Try again")), canRetry);
    }
});

test("every failure has its own message, and only a stale copy offers to load again", () => {
    showCategories();
    const form = (cause, code) =>
        render(h(ProductForm, { ...props, product, listHref: "/admin/menu", onSave() {}, onAction() {}, onReload() {}, isReloading: false, error: Object.assign(new Error("private", { cause }), { code }) }), "en");
    for (const [cause, code, text] of [
        [409, "PRODUCT_CHANGED", "nothing was saved"], [409, "CATEGORY_UNAVAILABLE", "Choose another one"], [409, "PRODUCT_IN_COMBO", "part of a combo"],
        [409, "CHOICE_IN_COMBO", "part of a combo"], [409, "CHOICE_NAME_TAKEN", "archived choice"], [409, "EXTRA_UNAVAILABLE", "extras"], [409, "PRODUCT_NEEDS_CHOICE", "at least one"],
        [500, "IMAGE_FAILED", "upload the image, so nothing was saved"], [503, "IMAGE_UPLOADS_OFF", "set up on this site"],
        [400, undefined, "accepted"], [401, undefined, "sign in again"], [404, undefined, "no longer exists"], [500, undefined, "sure it was saved"], [undefined, undefined, "sure it was saved"],
    ]) {
        const html = form(cause, code);
        assert.ok(html.includes(text), text);
        assert.ok(!html.includes(">private<"));
        assert.equal(Boolean(button(html, "Load the latest version")), code === "PRODUCT_CHANGED");
    }
});

test("every mistake has its own message, and an old picture address may stay", () => {
    const text = { nameArRequired: "required", categoryRequired: "category", tooLong: (max) => `max ${max}`, invalidText: "text", invalidImage: "image", invalidPrice: "price", invalidOrder: "order", choiceNameRequired: "choice name", choiceNameRepeated: "repeated" };
    const old = "https://old.example/a.jpg";
    const schema = buildProductSchema(text, old);
    const valid = { nameAr: "كبدة", nameEn: "", descriptionAr: "", descriptionEn: "", imageUrl: old, categoryId: "c1", kind: "FIXED", basePrice: "", isAvailable: false, isFeatured: false, displayOrder: 1, variants: [], extraIds: [], discountPercent: null, comboItems: [] };
    assert.equal(schema.parse(valid).imageUrl, old);
    for (const [change, message] of [
        [{ nameAr: " " }, "required"], [{ categoryId: "" }, "category"], [{ nameEn: "a".repeat(101) }, "max 100"], [{ nameAr: "a\tb" }, "text"],
        [{ imageUrl: "https://other.example/a.jpg" }, "image"], [{ basePrice: "0" }, "price"], [{ basePrice: "91.75" }, "price"], [{ displayOrder: NaN }, "order"], [{ displayOrder: 0 }, "order"],
    ]) {
        const { error } = schema.safeParse({ ...valid, ...change });
        assert.deepEqual(error.issues.map(({ path, message }) => [path[0], message]), [[Object.keys(change)[0], message]]);
    }

    // Every mistake in the choices shows at once, next to its own field
    const choice = (nameAr, price, data) => ({ nameAr, nameEn: "", price, isAvailable: true, ...data });
    const choices = buildProductSchema(text, null, null, [{ id: "a", price: "40.50" }]);
    const variants = [choice("بلدي", "40.50", { id: "a" }), choice(" بلدي ", "40.50"), choice("", "٤٠"), choice("فينو", "abc")];
    const { error } = choices.safeParse({ ...valid, imageUrl: "", variants });
    assert.deepEqual(error.issues.map(({ path, message }) => [path.join("."), message]).sort(), [
        ["variants.1.nameAr", "repeated"], ["variants.1.price", "price"], ["variants.2.nameAr", "choice name"], ["variants.3.price", "price"],
    ]);
});

// ---------- Saving ----------

const execute = (options, input) => client.getMutationCache().build(client, options).execute(input);

test("saving sends the right request once, and the lists are asked for again", async () => {
    const data = { nameAr: "كبدة", kind: "FIXED", imageUrl: null, basePrice: "10", variants: [], extraIds: [], discountPercent: null, comboItems: [] };
    const save = { data, isPublishing: false };
    const { updatedAt } = product;
    const old = { ...product, id: "a&b", imageUrl: "https://old.example/a.jpg" };
    const rest = { nameAr: data.nameAr, kind: "FIXED", basePrice: data.basePrice };
    for (const [options, input, method, url, body] of [
        [saveProductOptions(client, "admin-1"), save, "POST", "/api/admin/products", data],
        [saveProductOptions(client, "admin-1"), { data, isPublishing: true }, "POST", "/api/admin/products/publish", { ...data, confirmedPrice: "10" }],
        [saveProductOptions(client, "admin-1", product), { data, isPublishing: true }, "POST", "/api/admin/products/p1/publish", { updatedAt, product: { ...rest, confirmedPrice: "10" } }],
        // The picture didn't change, so it isn't sent
        [saveProductOptions(client, "admin-1", product), save, "PATCH", "/api/admin/products/p1", { ...rest, updatedAt }],
        [saveProductOptions(client, "admin-1", old), save, "PATCH", "/api/admin/products/a%26b", { ...rest, imageUrl: null, updatedAt }],
        [productActionOptions(client, "admin-1", product), "publish", "POST", "/api/admin/products/p1/publish", { updatedAt }],
    ]) {
        for (const status of [200, 409, 500]) {
            requests = [];
            showCategories();
            const list = productsOptions("admin-1", query()).queryKey;
            client.setQueryData(list, page([product]));
            answer = () => Response.json(status === 200 ? { success: true, data: { ...product, nameAr: "جديد" } } : { error: "private detail", code: "PRODUCT_CHANGED" }, { status });
            if (status === 200) await execute(options, input);
            else await assert.rejects(execute(options, input), (error) => error.cause === status && error.code === "PRODUCT_CHANGED" && !error.message.includes("private"));
            assert.equal(requests.length, 1);
            assert.deepEqual([requests[0].method, requests[0].url, JSON.parse(requests[0].body)], [method, url, body]);
            assert.equal(client.getQueryState(list).isInvalidated, true);
            assert.equal(client.getQueryState(categoriesOptions("admin-1").queryKey).isInvalidated, true);
        }
    }
});

// From what the form accepts to what is saved, with the real API behind the request
test("an old price with piasters doesn't block the form, and only a changed price is sent", async () => {
    const admin = await signUp({ role: "admin" });
    const { id: categoryId } = await addCategory("old-prices", "قديم");
    answer = () => {
        const { url, method, body } = requests.at(-1);
        const [id, action] = url.split("/").slice(4);
        const options = { headers: admin.bearer, body: JSON.parse(body) };
        return (action ? productAction(action, id, options) : adminProduct(method, id, options)).then(({ status, data }) => Response.json(data, { status }));
    };
    const open = async (id) => (await adminProduct("GET", id, { headers: admin.bearer })).data.data;

    for (const priceVerified of [true, false]) {
        const { id } = await addProduct({ id: categoryId }, { slug: `old-ui-${priceVerified}`, nameAr: "قديم", basePrice: 91.75, priceVerified });
        const submit = async (changes) => {
            const opened = await open(id);
            const result = buildProductSchema({}, opened.imageUrl, opened.basePrice).safeParse({ ...getFormValues(opened), ...changes });
            if (!result.success) return result.error.issues.map(({ path }) => path[0]);
            requests = [];
            await execute(saveProductOptions(client, "admin-1", opened), { data: result.data, isPublishing: false });
            const body = JSON.parse(requests[0].body);
            return body.product ?? body;
        };

        // Typed again in the same way or with Arabic digits, it's still the saved price
        for (const [nameAr, basePrice] of [["أول", "91.75"], ["تاني", " 91.75 "], ["تالت", "٩١٫٧٥"]]) {
            const body = await submit({ nameAr, basePrice });
            assert.ok(!("basePrice" in body), basePrice);
            const saved = await open(id);
            assert.deepEqual([saved.nameAr, saved.basePrice, saved.priceVerified, saved.status], [nameAr, "91.75", priceVerified, "PUBLISHED"]);
        }
        for (const basePrice of ["91.80", "91.7", "0", "-1"]) assert.deepEqual(await submit({ basePrice }), ["basePrice"], basePrice);

        assert.equal((await submit({ basePrice: "92" })).basePrice, "92");
        // It's published, so saving a new price confirms it
        assert.deepEqual([(await open(id)).basePrice, (await open(id)).priceVerified], ["92.00", true]);
        // The old price is a new one now
        assert.deepEqual(await submit({ basePrice: "91.75" }), ["basePrice"]);
        assert.equal((await submit({ basePrice: "" })).basePrice, null);
        assert.equal((await open(id)).basePrice, null);
    }
});

test("a page instead of JSON, or no internet, is still a plain failure", async () => {
    for (const fail of [() => new Response("<html>", { status: 502 }), () => Promise.reject(new TypeError("offline"))]) {
        answer = fail;
        await assert.rejects(execute(saveProductOptions(client, "admin-1"), { data: { kind: "FIXED", variants: [] }, isPublishing: false }), (error) => error.code === undefined);
    }
});

test("saving choices sends only what changed, and confirms only the right prices", async () => {
    answer = () => Response.json({ success: true, data: product });
    const save = async (opened, change, isPublishing = false) => {
        requests = [];
        const values = getFormValues(opened);
        const { data } = buildProductSchema({}, null, null, opened.variants).safeParse({ ...values, ...change(values) });
        await execute(saveProductOptions(client, "admin-1", opened), { data, isPublishing });
        const body = JSON.parse(requests[0].body);
        return { url: requests[0].url, method: requests[0].method, ...(body.product ?? body) };
    };
    const saved = { ...withVariants(variant("a", "40.50"), variant("b", "30.00", false), { ...variant("c", "20.00", false), isAvailable: false }), extras: [extra("x")] };
    const live = { ...saved, status: "PUBLISHED" };
    const price = (id, value) => ({ variants }) => ({ variants: variants.map((choice) => (choice.id === id ? { ...choice, price: value } : choice)) });
    const confirmed = ({ variants }) => variants.flatMap(({ id, confirmedPrice }) => (confirmedPrice ? [[id, confirmedPrice]] : []));

    // The place is sent only when the admin chose another, it may have moved meanwhile
    assert.ok(!("displayOrder" in (await save(live, () => ({ nameAr: "جديد" })))));
    assert.equal((await save(live, () => ({ displayOrder: 1 }))).displayOrder, 1);
    assert.equal((await save(live, () => ({ categoryId: "c2" }))).displayOrder, live.displayOrder);
    // Only a name: the choices and the extras stay home
    const renamed = await save(live, () => ({ nameAr: "جديد" }));
    assert.deepEqual([renamed.method, "variants" in renamed, "extraIds" in renamed], ["PATCH", false, false]);

    const repriced = await save(live, price("a", "45"));
    assert.equal(repriced.url, "/api/admin/products/p1/publish");
    assert.deepEqual(confirmed(repriced), [["a", "45"]]);
    assert.deepEqual(repriced.variants.map((choice) => "price" in choice), [true, false, false]);
    assert.deepEqual(repriced.archivedVariantIds, []);

    // Turned on now, so its price is confirmed now
    const turnedOn = await save(live, ({ variants }) => ({ variants: variants.map((choice) => ({ ...choice, isAvailable: true })) }));
    assert.deepEqual(confirmed(turnedOn), [["c", "20.00"]]);

    // A draft confirms nothing, publishing it covers everything on sale
    assert.equal((await save(saved, price("b", "35"))).method, "PATCH");
    assert.deepEqual(confirmed(await save(saved, () => ({}), true)), [["a", "40.50"], ["b", "30.00"]]);

    const moved = await save(live, ({ variants: [a, b] }) => ({ variants: [b, a], extraIds: [] }));
    assert.deepEqual([moved.variants.map(({ id }) => id), moved.archivedVariantIds, moved.extraIds, moved.method], [["b", "a"], ["c"], [], "PATCH"]);
});

test("a picture is uploaded once, before the product, and a failed upload saves nothing", async () => {
    const photo = new Blob(["x"], { type: "image/png" });
    const save = { data: { kind: "FIXED", nameAr: "كبدة", imageUrl: "/a.jpg", variants: [], extraIds: [] }, photo, isPublishing: false };
    for (const [status, code] of [[503, "IMAGE_UPLOADS_OFF"], [500, "IMAGE_FAILED"], [401, undefined]]) {
        requests = [];
        answer = () => Response.json({}, { status });
        await assert.rejects(execute(saveProductOptions(client, "admin-1"), save), (error) => error.code === code);
        assert.deepEqual(requests.map(({ url }) => url), ["/api/admin/products/images"]);
    }
    requests = [];
    // The upload works, the save after it fails
    answer = () => (requests.length === 1 ? Response.json({ success: true, data: { imageUrl: "https://new" } }) : Response.json({}, { status: 500 }));
    await assert.rejects(execute(saveProductOptions(client, "admin-1"), save));
    await assert.rejects(execute(saveProductOptions(client, "admin-1"), save));
    assert.deepEqual(requests.map(({ url }) => url), ["/api/admin/products/images", "/api/admin/products", "/api/admin/products"]);
    assert.equal(JSON.parse(requests[2].body).imageUrl, "https://new");
});
