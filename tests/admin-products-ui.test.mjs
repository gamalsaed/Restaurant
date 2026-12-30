import assert from "node:assert/strict";
import fs from "node:fs";
import { after, afterEach, beforeEach, test } from "node:test";
import { environmentManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { createElement as h, Suspense } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { addCategory, addProduct } from "./fixtures.mjs";
import { adminProduct, prisma, run, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const folder = "app/[locale]/(admin)/admin/menu";
// First, or Node gives the table a half loaded package that the dialog uses too
const { DataTable } = await load("shared/components/data-table/data-table.tsx");
const { ProductsManagement } = await load(`${folder}/_components/products-management.tsx`);
const { ProductEditor } = await load(`${folder}/_components/product-editor.tsx`);
const { ProductForm } = await load(`${folder}/_components/product-form.tsx`);
const { default: MenuPage } = await load(`${folder}/page.tsx`);
const { default: NewProductPage } = await load(`${folder}/new/page.tsx`);
const { productActionOptions, productOptions, productsOptions, saveProductOptions } = await load(`${folder}/_hooks/use-products.ts`);
const { getPriceSummary, getProductHref, getProductsHref, toProductsQuery } = await load(`${folder}/_utils/products.utils.ts`);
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
const props = { userId: "admin-1", currency: "EGP" };
const category = { id: "c1", nameAr: "السندوتشات", nameEn: "Sandwiches", isActive: true };
const product = {
    id: "p1", sku: "PRD-0A1B2C3D", slug: "liver", nameAr: "كبدة", nameEn: "Liver", descriptionAr: null, descriptionEn: null,
    imageUrl: null, category, kind: "FIXED", pricingType: "FIXED", variantType: null, isAddon: false, basePrice: "45.50",
    priceVerified: false, variants: [], status: "DRAFT", isAvailable: true, isFeatured: false, displayOrder: 3,
    canChangeKind: true, extraForCount: 0, updatedAt: "2026-12-29T10:00:00.000Z",
};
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
function showProduct(data, locale) {
    showCategories();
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
        if (Array.isArray(node)) return node.map(find).find(Boolean);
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
        assert.deepEqual((await run(cookie, () => type({}))).props, { userId: id, currency: "EGP" });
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
    assert.ok(!show({ ...product, priceVerified: true }).includes("Needs checking"));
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
        ["ar", ["إضافة منتج", "الاسم بالعربية", "الوصف بالإنجليزية", "سندوتش", "بالكيلو", "حفظ المنتج كمسودة", "العودة للمنيو"]],
        ["en", ["Add product", "Arabic name", "English description", "Sandwich", "By the kilo", "Save product as draft", "Back to menu"]],
    ]) {
        const html = render(h(ProductEditor, props), locale);
        for (const text of texts) assert.ok(html.includes(text), text);
        assert.equal(html.match(/<h1/g).length, 1);
        const ids = [...html.matchAll(/<label[^>]* for="([^"]+)"/g)].map(([, id]) => id);
        assert.equal(new Set(ids).size, 9);
        for (const id of ids) assert.ok(html.includes(` id="${id}"`), id);
        assert.ok(!html.includes(messages(locale).Admin.Products.kinds.OTHER));
        // A new product can't be confirmed, published or archived
        assert.ok(!html.includes(messages(locale).Admin.Products.Actions.archive));
    }
});

test("no categories and failed categories are explained in the form", async () => {
    showCategories([{ ...category, isActive: false }]);
    const html = render(h(ProductEditor, props), "en");
    assert.ok(html.includes("There are no active categories") && html.includes("/admin/categories"));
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

test("choices are shown but can't be typed", () => {
    const html = showProduct({ ...withVariants(variant("بلدي", "40.00"), variant("فينو", null, false)), canChangeKind: false }, "en");
    assert.ok(html.includes("40 EGP") && html.includes("Unknown price"));
    assert.ok(!html.includes("Price (EGP)"));
    assert.ok(html.includes("before its choices and prices are added"));
    assert.equal(button(html, "Publish product"), undefined);
});

test("confirming and publishing are offered one after the other", () => {
    const unknown = showProduct({ ...product, basePrice: null }, "en");
    assert.equal(button(unknown, "Confirm price"), undefined);
    assert.ok(isOff(button(unknown, "Publish product")) && unknown.includes("Enter a price and save it"));

    const priced = showProduct(product, "en");
    assert.ok(!isOff(button(priced, "Confirm price: 45.50 EGP")));
    assert.ok(isOff(button(priced, "Publish product")));

    const verified = showProduct({ ...product, priceVerified: true }, "en");
    assert.equal(button(verified, "Confirm price"), undefined);
    assert.ok(!isOff(button(verified, "Publish product")));

    const repriced = showProduct({ ...product, status: "PUBLISHED" }, "en");
    assert.ok(button(repriced, "Confirm price") && !button(repriced, "Publish product"));
    assert.ok(repriced.includes("order the product until its price is confirmed"));

    const live = showProduct({ ...product, priceVerified: true, status: "PUBLISHED", isAvailable: false }, "en");
    assert.equal(button(live, "Publish product"), undefined);
    assert.ok(live.includes("published but unavailable") && button(live, "Save changes") && button(live, "Archive product"));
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
        render(h(ProductForm, { ...props, product, onSave() {}, isSaving: false, onAction() {}, onReload() {}, isReloading: false, error: Object.assign(new Error("private", { cause }), { code }) }), "en");
    for (const [cause, code, text] of [
        [409, "PRODUCT_CHANGED", "nothing was saved"], [409, "CATEGORY_UNAVAILABLE", "Choose another one"], [409, "PRODUCT_IN_COMBO", "part of a combo"],
        [400, undefined, "accepted"], [401, undefined, "sign in again"], [404, undefined, "no longer exists"], [500, undefined, "sure it was saved"], [undefined, undefined, "sure it was saved"],
    ]) {
        const html = form(cause, code);
        assert.ok(html.includes(text), text);
        assert.ok(!html.includes(">private<"));
        assert.equal(Boolean(button(html, "Load the latest version")), code === "PRODUCT_CHANGED");
    }
});

test("every mistake has its own message, and an old picture address may stay", () => {
    const text = { nameArRequired: "required", categoryRequired: "category", tooLong: (max) => `max ${max}`, invalidText: "text", invalidImage: "image", invalidPrice: "price", invalidOrder: "order" };
    const old = "https://old.example/a.jpg";
    const schema = buildProductSchema(text, old);
    const valid = { nameAr: "كبدة", nameEn: "", descriptionAr: "", descriptionEn: "", imageUrl: old, categoryId: "c1", kind: "FIXED", basePrice: "", isAvailable: false, isFeatured: false, displayOrder: 0 };
    assert.equal(schema.parse(valid).imageUrl, old);
    for (const [change, message] of [
        [{ nameAr: " " }, "required"], [{ categoryId: "" }, "category"], [{ nameEn: "a".repeat(101) }, "max 100"], [{ nameAr: "a\tb" }, "text"],
        [{ imageUrl: "https://other.example/a.jpg" }, "image"], [{ basePrice: "0" }, "price"], [{ basePrice: "91.75" }, "price"], [{ displayOrder: NaN }, "order"], [{ displayOrder: -1 }, "order"],
    ]) {
        const { error } = schema.safeParse({ ...valid, ...change });
        assert.deepEqual(error.issues.map(({ path, message }) => [path[0], message]), [[Object.keys(change)[0], message]]);
    }
});

// ---------- Saving ----------

const execute = (options, input) => client.getMutationCache().build(client, options).execute(input);

test("saving sends the right request once, and the lists are asked for again", async () => {
    const data = { nameAr: "كبدة", imageUrl: null, basePrice: "10" };
    const { updatedAt } = product;
    const old = { ...product, id: "a&b", imageUrl: "https://old.example/a.jpg" };
    const rest = { nameAr: data.nameAr, basePrice: data.basePrice };
    for (const [options, input, method, url, body] of [
        [saveProductOptions(client, "admin-1"), data, "POST", "/api/admin/products", data],
        // The picture didn't change, so it isn't sent
        [saveProductOptions(client, "admin-1", product), data, "PATCH", "/api/admin/products/p1", { ...rest, updatedAt }],
        [saveProductOptions(client, "admin-1", old), data, "PATCH", "/api/admin/products/a%26b", { ...data, updatedAt }],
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
        return adminProduct(method, url.split("/").at(-1), { headers: admin.bearer, body: JSON.parse(body) }).then(({ status, data }) => Response.json(data, { status }));
    };
    const open = async (id) => (await adminProduct("GET", id, { headers: admin.bearer })).data.data;

    for (const priceVerified of [true, false]) {
        const { id } = await addProduct({ id: categoryId }, { slug: `old-ui-${priceVerified}`, nameAr: "قديم", basePrice: 91.75, priceVerified });
        const submit = async (changes) => {
            const opened = await open(id);
            const { nameAr, nameEn, descriptionAr, descriptionEn, imageUrl, kind, basePrice, isAvailable, isFeatured, displayOrder } = opened;
            const values = { nameAr, nameEn: nameEn ?? "", descriptionAr: descriptionAr ?? "", descriptionEn: descriptionEn ?? "", imageUrl: imageUrl ?? "", categoryId, kind, basePrice, isAvailable, isFeatured, displayOrder };
            const result = buildProductSchema({}, opened.imageUrl, opened.basePrice).safeParse({ ...values, ...changes });
            if (!result.success) return result.error.issues.map(({ path }) => path[0]);
            requests = [];
            await execute(saveProductOptions(client, "admin-1", opened), result.data);
            return JSON.parse(requests[0].body);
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
        assert.deepEqual([(await open(id)).basePrice, (await open(id)).priceVerified], ["92.00", false]);
        // The old price is a new one now
        assert.deepEqual(await submit({ basePrice: "91.75" }), ["basePrice"]);
        assert.equal((await submit({ basePrice: "" })).basePrice, null);
        assert.equal((await open(id)).basePrice, null);
    }
});

test("a page instead of JSON, or no internet, is still a plain failure", async () => {
    for (const fail of [() => new Response("<html>", { status: 502 }), () => Promise.reject(new TypeError("offline"))]) {
        answer = fail;
        await assert.rejects(execute(saveProductOptions(client, "admin-1"), {}), (error) => error.code === undefined);
    }
});
