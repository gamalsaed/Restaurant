// The pages for discounts and combos: what they show, what they send, and the alerts in the bell
import assert from "node:assert/strict";
import fs from "node:fs";
import { after, afterEach, beforeEach, test } from "node:test";
import { environmentManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { addCategory } from "./fixtures.mjs";
import { prisma, run, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const folder = "app/[locale]/(admin)/admin/menu";
await load("shared/components/data-table/data-table.tsx");
const { AddProductLink } = await load(`${folder}/_components/add-product-link.tsx`);
const { DiscountFields } = await load(`${folder}/_components/discount-fields.tsx`);
const { DiscountPicker } = await load(`${folder}/_components/discount-picker.tsx`);
const { ProductEditor } = await load(`${folder}/_components/product-editor.tsx`);
const { ComboStopPanel } = await load(`${folder}/_components/combo-stop-panel.tsx`);
const { default: NewComboPage } = await load(`${folder}/new-combo/page.tsx`);
const { default: DiscountsPage } = await load(`${folder}/discounts/page.tsx`);
const { discountOptions, productActionOptions, productOptions, productsOptions, saveProductOptions } = await load(`${folder}/_hooks/use-products.ts`);
const { componentOptions } = await load(`${folder}/_hooks/use-combo-components.ts`);
const { getChanges, getFormValues, getRequired, hasInput, toProductsQuery } = await load(`${folder}/_utils/products.utils.ts`);
const { categoriesOptions } = await load("app/[locale]/(admin)/admin/categories/_hooks/use-categories.ts");
const { buildProductSchema } = await load("shared/_schemas/admin-products.schema.ts");
const { NotificationItem } = await load("features/notifications/_components/notification-item.tsx");
const { ComboCard } = await load("app/[locale]/(customer)/(home)/_components/combo-card.tsx");
const { ComboContents } = await load("app/[locale]/(customer)/products/_components/combo-contents.tsx");
const { getComboSaving } = await load("app/[locale]/(customer)/products/_utils/product.utils.ts");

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
    client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } });
});
afterEach(() => client.clear());
after(() => {
    globalThis.fetch = realFetch;
    return stop(prisma);
});

const messages = (locale) => JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)));
const render = (element, locale = "en", searchParams = "") =>
    renderToStaticMarkup(
        h(NextIntlClientProvider, { locale, messages: messages(locale), timeZone: "UTC", onError: (error) => { throw error; } },
            h(QueryClientProvider, { client }, h(NuqsTestingAdapter, { searchParams }, element))),
    );
const button = (html, text) => [...html.matchAll(/<button[^>]*>.*?<\/button>/g)].map(([tag]) => tag).find((tag) => tag.includes(text));
// The page escapes quotes
const escaped = (text) => text.replaceAll("'", "&#x27;");
const isOff = (tag) => /aria-disabled="true"|disabled=""/.test(tag);
const execute = (options, input) => client.getMutationCache().build(client, options).execute(input);

const combos = { id: "c9", nameAr: "كومبو", nameEn: "Combos", isActive: true };
const props = { userId: "admin-1", currency: "EGP", combosCategory: combos };
const category = { id: "c1", nameAr: "الأساسي", nameEn: "Mains", isActive: true };
const product = {
    id: "p1", sku: "PRD-1", slug: "rice", nameAr: "رز", nameEn: "Rice", descriptionAr: null, descriptionEn: null,
    imageUrl: null, category, kind: "FIXED", pricingType: "FIXED", variantType: null, isAddon: false, basePrice: "60.00",
    priceVerified: true, variants: [], status: "PUBLISHED", isAvailable: true, isFeatured: false, displayOrder: 1,
    canChangeKind: true, extraForCount: 0, updatedAt: "2026-12-29T10:00:00.000Z", extras: [],
    discountPercent: null, discountStartsAt: null, discountEndsAt: null, comboStop: null, comboItems: [], comboEvent: null,
};
const drink = { ...product, id: "p2", nameAr: "عصير", nameEn: "Juice", basePrice: "30.00" };
const item = ({ id, nameAr, nameEn }, quantity, problem = null) =>
    ({ productId: id, variantId: null, quantity, nameAr, nameEn, variantNameAr: null, variantNameEn: null, problem });
const combo = {
    ...product, id: "k1", nameAr: "كومبو اتنين", nameEn: "Combo for two", kind: "COMBO", category: combos, basePrice: "130.00",
    comboItems: [item(product, 2), item(drink, 1)],
};
function showCombo(data = combo, locale = "en", components = [product, drink]) {
    client.setQueryData(categoriesOptions("admin-1").queryKey, { success: true, data: [category, combos] });
    for (const component of components) client.setQueryData(componentOptions("admin-1", component.id).queryKey, { success: true, data: component });
    client.setQueryData(productOptions("admin-1", data.id).queryKey, { success: true, data });
    return render(h(ProductEditor, { ...props, productId: data.id }), locale);
}

test("the menu leads to a new product, a new combo and the discounts, and keeps its filters", () => {
    for (const [locale, texts] of [["ar", ["إضافة منتج", "إضافة كومبو", "إضافة خصم"]], ["en", ["Add product", "Add combo", "Add discount"]]]) {
        const html = render(h(AddProductLink), locale, "?page=2&categoryId=c1");
        for (const text of texts) assert.ok(html.includes(text), text);
        for (const page of ["new", "new-combo", "discounts"]) assert.match(html, new RegExp(`/admin/menu/${page}\\?page=2&amp;categoryId=c1`));
    }
});

test("only an active admin opens the discounts and the new combo", async () => {
    const category = await addCategory("combos", "كومبو", "Combos");
    for (const Page of [NewComboPage, DiscountsPage]) {
        const { type } = (await Page()).props.children.props.children;
        const goesTo = (headers, href) => assert.rejects(run(headers, () => type({})), (error) => error.href === href);
        await goesTo({}, "/sign-in");
        for (const data of [{}, { role: "driver" }, { role: "admin", banned: true }, { role: "admin", archivedAt: new Date() }]) {
            await goesTo((await signUp(data)).cookie, "/not-allowed");
        }
        const { id, cookie } = await signUp({ role: "admin" });
        const shown = (await run(cookie, () => type({}))).props;
        assert.equal(shown.userId, id);
        if (Page === NewComboPage) assert.deepEqual([shown.isCombo, shown.combosCategory.id], [true, category.id]);
    }
});

// ---------- Discounts ----------

const fields = (data, locale) =>
    render(h(DiscountFields, { value: null, onChange() {}, startsNow: false, onStartsNowChange() {}, offers: [{ price: 100 }], isPerKilo: false, currency: "EGP", ...data }), locale);

test("the discount shows every price before and after, by the kilo too", () => {
    const html = fields({ value: 10, offers: [{ name: "Small", price: 75 }, { name: "Large", price: 100 }, { name: "Odd", price: null }] });
    for (const text of ["75 EGP", "68 EGP", "100 EGP", "90 EGP", "Price unknown"]) assert.ok(html.includes(text), text);
    assert.match(fields({ value: 20, offers: [{ price: 200 }], isPerKilo: true }), /160 EGP/);
    assert.ok(fields({ value: 10 }, "ar").includes("إزالة الخصم"));
    for (const value of [0, 100, 1.5, NaN]) assert.ok(fields({ value }).includes("Enter a whole number from 1 to 99"), String(value));
    assert.ok(fields({ value: 99, offers: [{ price: 1 }] }).includes("brings one of the prices to zero"));
});

test("a saved discount says if it is on, and can be removed whatever its dates", () => {
    const day = 24 * 60 * 60 * 1000;
    const at = (days) => new Date(Date.now() + days * day).toISOString();
    for (const [dates, text] of [[{}, "10% off now"], [{ discountStartsAt: at(2) }, "10% off, not started"], [{ discountEndsAt: at(-2) }, "10% off, ended"]]) {
        const saved = { ...product, discountPercent: 10, ...dates };
        const html = fields({ value: 10, product: saved });
        assert.ok(html.includes(text) && button(html, "Remove discount"), text);
        assert.equal(html.includes("Start now and stay on"), Object.keys(dates).length > 0);
    }
    // In the form it waits for the save, and can be taken back until then
    const waiting = fields({ value: null, product: { ...product, discountPercent: 10 } });
    assert.ok(waiting.includes("It will be removed when you save") && button(waiting, "Undo"));
});

test("an old discount on a combo can only be removed", () => {
    const html = fields({ value: 10, canSet: false, product: { ...combo, discountPercent: 10 } });
    assert.ok(!html.includes("<input") && button(html, "Remove discount"));
    assert.ok(!showCombo().includes("Discount (%)"));
    assert.ok(button(showCombo({ ...combo, discountPercent: 10 }), "Remove discount"));
});

test("the discounts page lists products, says why a combo has none, and goes back to the same menu", () => {
    client.setQueryData(productsOptions("admin-1", toProductsQuery({ page: 1, categoryId: null, availability: null })).queryKey, {
        success: true, data: [product, { ...drink, discountPercent: 20 }, combo],
        pagination: { page: 1, limit: 10, total: 3, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
    });
    const html = render(h(DiscountPicker, props), "en", "?page=3&categoryId=c1");
    for (const text of ['aria-label="Add a discount to Rice"', 'aria-label="Edit the discount of Juice"', "20% off now", "takes no discount"]) assert.ok(html.includes(text), text);
    assert.ok(!html.includes('aria-label="Add a discount to Combo for two"'));
    assert.ok(html.includes("/admin/menu?page=3&amp;categoryId=c1"));
});

test("the discounts page saves only the discount, with the copy it was opened on", async () => {
    const { updatedAt } = product;
    for (const change of [{ discountPercent: 20 }, { discountPercent: null }, { discountPercent: 20, clearDiscountDates: true }]) {
        requests = [];
        answer = () => Response.json({ success: true, data: product });
        await execute(discountOptions(client, "admin-1", product), change);
        assert.deepEqual([requests.length, requests[0].method, requests[0].url, JSON.parse(requests[0].body)], [1, "PATCH", "/api/admin/products/p1", { ...change, updatedAt }]);
    }
    answer = () => Response.json({ code: "PRODUCT_CHANGED" }, { status: 409 });
    await assert.rejects(execute(discountOptions(client, "admin-1", product), { discountPercent: 5 }), (error) => error.code === "PRODUCT_CHANGED");
});

test("the form sends a discount only when it changed", () => {
    const saved = { ...product, discountPercent: 10 };
    const change = (values) => {
        const { data } = buildProductSchema({}, null, saved.basePrice, [], 10).safeParse({ ...getFormValues(saved), ...values });
        const { discountPercent, clearDiscountDates } = getChanges(data, saved);
        return [discountPercent, clearDiscountDates];
    };
    assert.deepEqual(change({ nameEn: "New" }), [undefined, undefined]);
    assert.deepEqual(change({ discountPercent: 20 }), [20, undefined]);
    assert.deepEqual(change({ discountPercent: null }), [null, undefined]);
    assert.deepEqual(change({ clearDiscountDates: true }), [10, true]);
});

// ---------- Combos ----------

test("a new combo has its own category, and says so when there is none", () => {
    client.setQueryData(categoriesOptions("admin-1").queryKey, { success: true, data: [category, combos] });
    for (const locale of ["ar", "en"]) {
        const texts = messages(locale).Admin.Products;
        const html = render(h(ProductEditor, { ...props, isCombo: true }), locale);
        assert.ok(html.includes(texts.Combo.newTitle) && html.includes(escaped(texts.Combo.items)) && html.includes(locale === "ar" ? "كومبو" : "Combos"));
        // No other type to choose
        assert.ok(!html.includes('role="radio"') && isOff(button(html, texts.Save.publish)));
        for (const [combosCategory, title] of [[null, texts.Combo.noCategoryTitle], [{ ...combos, isActive: false }, texts.Combo.categoryOffTitle]]) {
            const notice = render(h(ProductEditor, { ...props, combosCategory, isCombo: true }), locale);
            assert.ok(notice.includes(escaped(title)) && notice.includes("/admin/categories") && !notice.includes("<form"));
        }
    }
    assert.ok(!render(h(ProductEditor, props)).includes(">Combo<"));
});

test("the combo shows its items, what they cost alone, and what the customer saves", () => {
    const html = showCombo();
    for (const text of ["60 EGP each", "120 EGP", "30 EGP each", "150 EGP", "Customer saves", "20 EGP", 'aria-label="Quantity of Rice"', 'aria-label="Move Juice"']) assert.ok(html.includes(text), text);
    // An item's own discount counts
    assert.ok(showCombo(combo, "en", [{ ...product, discountPercent: 50 }, drink]).includes("30 EGP more than its items") === false);
    assert.ok(showCombo({ ...combo, basePrice: "160.00" }).includes("10 EGP more than its items"));
    assert.ok(showCombo(combo, "en", [{ ...product, isAvailable: false }, drink]).includes("Unavailable"));
    assert.ok(showCombo(combo, "en", [{ ...product, basePrice: null, priceVerified: false }, drink]).includes("Price unknown"));
});

test("saving waits until every item's price is here", () => {
    const draft = { ...combo, status: "DRAFT" };
    client.setQueryData(categoriesOptions("admin-1").queryKey, { success: true, data: [combos] });
    assert.ok(isOff(button(showCombo(draft, "en", [product]), "Save and publish")));
    assert.ok(!isOff(button(showCombo(draft), "Save and publish")));
});

test("publishing a combo waits for two items", () => {
    const empty = getFormValues(undefined, "c9");
    assert.deepEqual([empty.kind, empty.categoryId, hasInput(empty, undefined, empty)], ["COMBO", "c9", false]);
    const check = (comboItems) => {
        const values = { ...empty, nameAr: "كومبو", basePrice: "130", comboItems };
        const issues = buildProductSchema({}).safeParse(values).error?.issues ?? [];
        return getRequired(values, issues.map(({ path }) => path), true).map(({ field }) => field);
    };
    const line = (quantity) => ({ productId: "p1", variantId: null, quantity });
    assert.deepEqual(check([]), ["comboItems"]);
    assert.deepEqual(check([line(1)]), ["comboItems"]);
    assert.deepEqual(check([line(NaN)]), ["comboItems"]);
    assert.deepEqual(check([line(2)]), []);
});

test("a combo sends its items only when they changed, and the total the admin saw with a price", async () => {
    answer = () => Response.json({ success: true, data: combo });
    const save = async (change, opened = combo) => {
        requests = [];
        const { data } = buildProductSchema({}, null, combo.basePrice).safeParse({ ...getFormValues(combo), ...change });
        await execute(saveProductOptions(client, "admin-1", opened), { data, isPublishing: !opened, comboTotal: 150 });
        const body = JSON.parse(requests[0].body);
        return body.product ?? body;
    };
    const renamed = await save({ nameEn: "New" });
    assert.deepEqual(["comboItems" in renamed, "comboTotal" in renamed], [false, false]);
    const comboItems = [{ productId: "p1", variantId: null, quantity: 3 }];
    const changed = await save({ comboItems });
    assert.deepEqual([changed.comboItems, changed.comboTotal], [comboItems, 150]);
    assert.equal((await save({ basePrice: "140" })).comboTotal, 150);
    assert.equal((await save({}, null)).comboTotal, 150);
});

// ---------- The stop ----------

const panel = (data, state) =>
    render(h(ComboStopPanel, { product: { ...combo, ...data }, currency: "EGP", onAction() {}, action: undefined, isSaving: false, isDirty: false, ...state }));

test("the panel says what is missing, and offers a decision only when nothing is", () => {
    assert.equal(panel({}), "");
    // Not on sale by the admin's own choice
    assert.equal(panel({ comboStop: "READY", isAvailable: false }), "");
    const missing = [item(product, 2, "UNAVAILABLE"), item(drink, 1)];
    for (const comboStop of ["BLOCKED", null, "READY"]) {
        const html = panel({ comboStop, comboItems: missing });
        assert.ok(html.includes("part of it is unavailable") && html.includes("Rice") && !html.includes("Juice"));
        assert.ok(!html.includes("<button"), String(comboStop));
    }
    const ready = panel({ comboStop: "READY" });
    assert.ok(!isOff(button(ready, "Reactivate combo")) && button(ready, "Keep it off"));
    const off = panel({ comboStop: "KEPT_OFF" });
    assert.ok(button(off, "Reactivate combo") && !button(off, "Keep it off"));
    // The form would be lost, or the answer would be sent twice
    for (const state of [{ isDirty: true }, { action: "reactivate" }, { isSaving: true }]) assert.ok(isOff(button(panel({ comboStop: "READY" }, state), "Reactivate combo")));
});

test("the decision is about the last thing the admin saw", async () => {
    answer = () => Response.json({ success: true, data: combo });
    const opened = { ...combo, comboStop: "READY", comboEvent: { id: 7, action: "READY" } };
    for (const [action, decision] of [["reactivate", "REACTIVATE"], ["keep-off", "KEEP_OFF"]]) {
        requests = [];
        await execute(productActionOptions(client, "admin-1", opened), action);
        assert.deepEqual([requests[0].method, requests[0].url, JSON.parse(requests[0].body)], ["POST", "/api/admin/products/k1/combo-stop", { eventId: 7, decision }]);
    }
});

test("the bell shows a combo by its name, with the reason and a link to it", () => {
    const alert = (type, data) => ({
        id: "n1", type, comboId: "k1", nameAr: combo.nameAr, nameEn: combo.nameEn, isCurrent: true, isRead: false,
        components: type === "COMBO_READY" ? [] : [{ ...item(product, 1), reason: "UNAVAILABLE" }], ...data,
    });
    const show = (notification, locale) =>
        render(h(NotificationItem, { notification, ordersHref: "/admin/orders", onOpen() {}, onRead() {}, onSelect() {} }), locale);
    for (const [type, text] of [["COMBO_STOPPED", "Rice: unavailable"], ["COMBO_PARTLY_RECOVERED", "Still missing"], ["COMBO_READY", "ready for review"]]) {
        const html = show(alert(type));
        assert.ok(html.includes("/admin/menu/k1") && html.includes("Combo for two") && html.includes(text) && html.includes("Review combo"), type);
        assert.ok(show(alert(type), "ar").includes("كومبو اتنين"));
    }
    assert.ok(show(alert("COMBO_READY", { isCurrent: false })).includes("nothing to decide"));
    const order = show({ id: "n2", type: "NEW_ORDER", orderId: "o1", orderNumber: 1001, isRead: false });
    assert.ok(order.includes("/admin/orders/o1") && order.includes("1001") && !order.includes("Review combo"));
});

test("the bell says what came back, what is still missing, and asks only when there is something to decide", () => {
    const rice = item(product, 1);
    const medium = { ...rice, productId: "p3", variantId: "v1", nameAr: "برجر", nameEn: "Burger", variantNameAr: "وسط", variantNameEn: "Medium" };
    // Never got an English name
    const large = { ...medium, variantId: "v2", variantNameAr: "كبير", variantNameEn: null };
    const show = (type, data, locale) =>
        render(h(NotificationItem, {
            notification: {
                id: "n1", type, comboId: "k1", nameAr: combo.nameAr, nameEn: combo.nameEn, isCurrent: true, isRead: false, components: [], ...data,
            },
            ordersHref: "/admin/orders", onOpen() {},
        }), locale);
    const has = (html, ...texts) => texts.forEach((text) => assert.ok(html.includes(text), text));
    const hasNot = (html, ...texts) => texts.forEach((text) => assert.ok(!html.includes(text), text));

    const partly = { components: [{ ...medium, reason: "CHOICE_UNAVAILABLE" }], recovery: { items: [rice], isBack: true } };
    has(show("COMBO_PARTLY_RECOVERED", partly), "Available again: Rice.", "Still missing: Burger (Medium): the choice is unavailable.", "still stopped");
    hasNot(show("COMBO_PARTLY_RECOVERED", partly), "start it again");
    has(show("COMBO_PARTLY_RECOVERED", partly, "ar"), "رجع متاح: رز.", "لسه ناقص: برجر (وسط): الاختيار مش متاح.", "الكومبو لسه متوقف.");
    hasNot(show("COMBO_PARTLY_RECOVERED", partly, "ar"), "تحب تفعّله");

    const ready = { recovery: { items: [medium, large], isBack: true } };
    has(show("COMBO_READY", ready), "Available again: Burger (Medium) and Burger (كبير).", "All items of Combo for two are available.", "still stopped", "start it again?");
    has(show("COMBO_READY", ready, "ar"), "رجع متاح: برجر (وسط) وبرجر (كبير).", "كل مكونات «كومبو اتنين» متاحة.", "تحب تفعّله؟");

    // Taken out of the combo, so nobody says it is back
    const changed = { recovery: { items: [rice], isBack: false } };
    has(show("COMBO_READY", changed), "No longer missing: Rice.");
    hasNot(show("COMBO_READY", changed), "Available again");
    has(show("COMBO_READY", changed, "ar"), "مبقاش ضمن النواقص: رز.");
    hasNot(show("COMBO_READY", changed, "ar"), "رجع متاح");

    // Over: the same facts, and no question
    for (const [type, data] of [["COMBO_READY", ready], ["COMBO_PARTLY_RECOVERED", partly]]) {
        const old = show(type, { ...data, isCurrent: false });
        has(old, "Available again", "nothing to decide");
        hasNot(old, "start it again", "still stopped. ", "Review combo");
        hasNot(show(type, { ...data, isCurrent: false }, "ar"), "تحب تفعّله", "الكومبو لسه متوقف");
    }

    // An alert from before, or with details that can't be read
    const plain = show("COMBO_READY");
    has(plain, "All items of Combo for two are available.");
    hasNot(plain, "Available again", "No longer missing", "undefined");
});

// ---------- The customer ----------

const part = (data) => ({ nameAr: "رز", nameEn: "Rice", variantNameAr: null, variantNameEn: null, quantity: 1, price: 60, discountPercent: null, discountStartsAt: null, discountEndsAt: null, ...data });
const sold = { basePrice: 130, discountPercent: null, comboItems: [part({ quantity: 2 }), part({ nameAr: "عصير", nameEn: "Juice", variantNameAr: "كبير", variantNameEn: "Large", price: 30 })] };

test("the customer sees what is in the combo, and a saving that is true now", () => {
    const now = Date.now();
    assert.deepEqual(getComboSaving(sold, now), { total: 150, saving: 20 });
    const [rice, juice] = sold.comboItems;
    const ended = { ...rice, discountPercent: 10, discountEndsAt: new Date(now - 1000) };
    assert.deepEqual(getComboSaving({ ...sold, comboItems: [ended, juice] }, now), { total: 150, saving: 20 });
    // 60 at 10% is 54, twice, with 30
    assert.deepEqual(getComboSaving({ ...sold, comboItems: [{ ...rice, discountPercent: 10 }, juice] }, now), { total: 138, saving: 8 });
    // Nothing is promised when the combo isn't cheaper, or a price is unknown
    assert.equal(getComboSaving({ ...sold, basePrice: 150 }, now), null);
    assert.equal(getComboSaving({ ...sold, comboItems: [rice, { ...juice, price: null }] }, now), null);

    const html = render(h(ComboContents, { product: sold }));
    for (const text of ["In this combo", "2 × Rice", "1 × Juice", "Large"]) assert.ok(html.includes(text), text);
    assert.ok(render(h(ComboContents, { product: sold }), "ar").includes("الكومبو فيه"));
    assert.equal(render(h(ComboContents, { product: { ...sold, comboItems: [] } })), "");
});

test("a combo without a photo gets a picture of its own on the home page, not an empty space", () => {
    const combo = { ...sold, slug: "combo", nameAr: "كومبو", nameEn: "Combo", descriptionAr: null, descriptionEn: null, pricingType: "FIXED", priceVerified: true, variants: [], extras: [], discountStartsAt: null, discountEndsAt: null };
    const card = (imageUrl) => render(h(ComboCard, { product: { ...combo, imageUrl } }));
    assert.ok(card(null).includes("lucide-utensils-crossed") && !card(null).includes("<img"));
    assert.ok(card("/images/combo.jpg").includes('src="/images/combo.jpg"') && !card("/images/combo.jpg").includes("lucide-utensils-crossed"));
});
