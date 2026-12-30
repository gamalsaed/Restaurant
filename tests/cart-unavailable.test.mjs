import assert from "node:assert/strict";
import fs from "node:fs";
import { after, test } from "node:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, stop } from "./setup.mjs";

const customer = "app/[locale]/(customer)";
const { CartContext } = await load("shared/providers/cart-provider.tsx");
const { CartContent } = await load(`${customer}/cart/_components/cart-content.tsx`);
const { CheckoutContent } = await load(`${customer}/checkout/_components/checkout-content.tsx`);
const { addToCart, changeQuantity, getCartCount, getCartLines, getCartTotal, getUnavailableItems, removeFromCart } =
    await load(`${customer}/cart/_utils/cart.utils.ts`);
const { getOrderTotal, getSummary } = await load(`${customer}/checkout/_utils/checkout.ts`);

after(() => stop({ $disconnect() {} }));

const messages = (locale) => JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)));
const product = (slug, nameAr, nameEn, changes) => ({
    slug, nameAr, nameEn, descriptionAr: null, descriptionEn: null, imageUrl: null, pricingType: "FIXED", variantType: null,
    priceVerified: true, basePrice: 50, isFeatured: false, discountPercent: null, discountStartsAt: null, discountEndsAt: null,
    category: { slug: "sides" }, variants: [], extras: [], ...changes,
});
const salad = product("salad", "سلطة", "Salad");
const kofta = product("kofta", "كفتة", "Kofta", {
    pricingType: "WEIGHT", basePrice: 400, extras: [{ slug: "extra-tahini", nameAr: "طحينة", nameEn: "Tahini", price: 5 }],
});
const kebda = product("kebda", "كبدة", "Liver", {
    pricingType: "VARIANT", basePrice: null, variantType: "BREAD",
    variants: [{ id: "fino", nameAr: "فينو", nameEn: "Fino", price: 55, priceVerified: true, isAvailable: true, imageUrl: null }],
});
const all = [salad, kofta, kebda];

const choice = (productSlug, changes) => ({ productSlug, variantId: null, weightGrams: null, extraSlugs: [], customerNotes: "", quantity: 1, ...changes });
const items = [
    choice("salad", { quantity: 2 }),
    choice("kofta", { weightGrams: 500, extraSlugs: ["extra-tahini"], customerNotes: "من غير شطة", quantity: 3 }),
    choice("kebda", { variantId: "fino" }),
    choice("deleted", { quantity: 4 }),
].reduce((cart, item) => addToCart(cart, item), []);

const without = (...slugs) => all.filter(({ slug }) => !slugs.includes(slug));
const slugsOf = (list) => list.map(({ productSlug }) => productSlug);
const split = (cart, products) => {
    const lines = getCartLines(cart, products);
    return { lines, unavailable: getUnavailableItems(cart, lines) };
};

test("every item is either in the total or marked unavailable, never lost", () => {
    for (const products of [all, without("kofta"), without("kofta", "kebda"), []]) {
        const { lines, unavailable } = split(items, products);
        assert.equal(lines.length + unavailable.length, items.length);
        // The number in the navbar is every piece the cart page lists
        const listed = [...lines.map(({ item }) => item), ...unavailable];
        assert.equal(getCartCount(listed), getCartCount(items));
    }
});

test("only what can be ordered is paid for, the same in the cart and at checkout", () => {
    const { lines, unavailable } = split(items, without("kofta"));
    assert.deepEqual(slugsOf(unavailable), ["kofta", "deleted"]);
    assert.equal(getCartTotal(lines), 2 * 50 + 55);

    const summary = getSummary(items, without("kofta"), true);
    assert.deepEqual(summary.lines.map(({ name }) => name), ["Salad", "Liver"]);
    assert.equal(getOrderTotal(summary.lines, null), getCartTotal(lines));
    assert.equal(summary.hasUnavailable, true);
    assert.equal(getSummary(items.slice(0, 3), all, true).hasUnavailable, false);
});

test("an item keeps its choices while unavailable, and comes back with its product", () => {
    const saved = JSON.stringify(items);
    split(items, []);
    assert.equal(JSON.stringify(items), saved);

    const { lines } = split(JSON.parse(saved), all);
    const { item, unitPrice } = lines.find(({ product }) => product.slug === "kofta");
    assert.deepEqual([item.weightGrams, item.extraSlugs, item.customerNotes, item.quantity, unitPrice], [500, ["extra-tahini"], "من غير شطة", 3, 205]);
});

test("a price that is gone makes the item unavailable too", () => {
    const { unavailable } = split(items.slice(0, 1), [{ ...salad, priceVerified: false }]);
    assert.deepEqual(slugsOf(unavailable), ["salad"]);
});

test("removing the unavailable items leaves a cart that can be ordered", () => {
    let cart = items;
    for (const { id } of split(items, without("kofta")).unavailable) cart = removeFromCart(cart, id);
    assert.deepEqual(slugsOf(cart), ["salad", "kebda"]);
    assert.equal(getSummary(cart, without("kofta"), true).hasUnavailable, false);
    assert.equal(getCartCount(changeQuantity(cart, cart[0].id, 5)), 6);
});

function render(node, cart, locale = "ar") {
    const value = { items: cart, count: getCartCount(cart), isLoaded: true, addItem() {}, setQuantity() {}, removeItem() {} };
    const client = new QueryClient();
    return renderToStaticMarkup(
        h(NextIntlClientProvider, { locale, messages: messages(locale), timeZone: "UTC" },
            h(QueryClientProvider, { client }, h(CartContext, { value }, node))),
    ).replaceAll("&#x27;", "'");
}
const renderCart = (cart, products, locale) =>
    render(h(CartContent, { products, hiddenProducts: all.filter((product) => !products.includes(product)) }), cart, locale);
const renderCheckout = (cart, products, locale) => render(h(CheckoutContent, { products, userId: undefined }), cart, locale);
const buttonWith = (html, text) => [...html.matchAll(/<button[^>]*>.*?<\/button>/g)].map(([button]) => button).find((button) => button.includes(text));

test("the cart page lists unavailable items with a way to remove them, in both languages", () => {
    for (const locale of ["ar", "en"]) {
        const { CartPage: t } = messages(locale);
        const html = renderCart(items, without("kofta"), locale);
        assert.ok(html.includes(t.unavailable.notice));
        assert.equal(html.split(t.unavailable.badge).length - 1, 2);
        // The name of the hidden product, and a general one for the product that is gone
        const names = [locale === "ar" ? "كفتة" : "Kofta", t.unavailable.unknownName];
        for (const name of names) assert.ok(html.includes(`aria-label="${t.removeProduct.replace("{name}", name)}"`), name);
        for (const name of names) assert.ok(!html.includes(`aria-label="${t.editProduct.replace("{name}", name)}"`), name);
        assert.ok(html.includes("من غير شطة"));
        assert.ok(!html.includes('href="/checkout"'));
        assert.match(buttonWith(html, t.checkout), /disabled/);
    }
});

test("a cart with only unavailable items is not empty, and an available one works as before", () => {
    const { CartPage: t } = messages("ar");
    const hidden = renderCart(items.slice(3), all);
    assert.ok(!hidden.includes(t.empty.title) && hidden.includes(t.unavailable.badge));

    const fine = renderCart(items.slice(0, 3), all);
    assert.ok(!fine.includes(t.unavailable.badge) && fine.includes('href="/checkout"'));
    assert.ok(renderCart([], all).includes(t.empty.title));
});

test("checkout can't be confirmed while the cart has unavailable items", () => {
    for (const locale of ["ar", "en"]) {
        const { CheckoutPage: t, CartPage } = messages(locale);
        for (const cart of [items, items.slice(3)]) {
            const html = renderCheckout(cart, all, locale);
            assert.ok(html.includes(t.unavailable) && html.includes('href="/cart"'));
            assert.match(buttonWith(html, t.confirm), /disabled/);
            assert.ok(!html.includes(CartPage.empty.title));
        }
        const fine = renderCheckout(items.slice(0, 3), all, locale);
        assert.ok(!fine.includes(t.unavailable));
        assert.doesNotMatch(buttonWith(fine, t.confirm), / disabled=/);
    }
});
