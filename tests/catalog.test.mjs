import assert from "node:assert/strict";
import fs from "node:fs";
import { after, before, describe, test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { addProduct, addProductsThatCantBeOrdered, seedMenu } from "./fixtures.mjs";
import { addAddress, addZone, placeOrder, prisma, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const page = "app/[locale]/(customer)";
const { getMenu, getProducts, getHiddenProducts } = await load(`${page}/products/_services/product.service.ts`);
const { getCheckoutProducts } = await load("shared/_services/checkout-catalog.service.ts");
const { priceCheckout } = await load("shared/_utils/checkout-pricing.utils.ts");
const { checkDiscount, getDiscountChanges } = await load(`${page}/products/_utils/product.utils.ts`);
const { getCartLines } = await load(`${page}/cart/_utils/cart.utils.ts`);
const { CartContent } = await load(`${page}/cart/_components/cart-content.tsx`);
const { CartContext } = await load("shared/providers/cart-provider.tsx");
const { default: Home } = await load(`${page}/(home)/page.tsx`);
const { default: MenuPage } = await load(`${page}/menu/page.tsx`);
const { generateStaticParams } = await load(`${page}/products/[slug]/page.tsx`);
const { ProductDetails } = await load(`${page}/products/[slug]/_components/product-details.tsx`);

let customer, addressId;
before(async () => {
    await addZone(0, 10, 20);
    customer = await signUp({ phoneNumber: "01012345678" });
    addressId = await addAddress(customer);
    await prisma.restaurantSettings.create({ data: { nameAr: "Test", isOpen: true } });
});
after(() => stop(prisma));

const cartItem = (changes) => ({
    id: JSON.stringify(changes), productSlug: "hawawshi", variantId: null, weightGrams: null, extraSlugs: [], customerNotes: null, quantity: 1, ...changes,
});
const order = (items) => placeOrder({
    headers: customer.cookie,
    // The id is the cart's own, the server takes only the choices
    body: { submissionKey: crypto.randomUUID(), addressId, buildingNumber: "12", items: items.map((item) => ({ ...item, id: undefined })) },
});

const messages = (locale) => JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)));
const intl = (locale, element) =>
    renderToStaticMarkup(h(NextIntlClientProvider, { locale, messages: messages(locale), timeZone: "UTC" }, element));
const showCart = async (items, locale = "en") => {
    const cart = { items, isLoaded: true, addItem() {}, setQuantity() {}, removeItem() {}, removeItems: () => true };
    const props = { products: await getProducts(), hiddenProducts: await getHiddenProducts() };
    return intl(locale, h(CartContext, { value: cart }, h(CartContent, props)));
};

const count = (html, text) => html.split(text).length - 1;
// Escaped the same way as on the page, for words with an apostrophe
const escaped = (text) => renderToStaticMarkup(text);
const removeButton = (locale, name) => `aria-label="${escaped(messages(locale).CartPage.removeProduct.replace("{name}", name))}"`;

// names has one entry for each item that can't be ordered
function assertUnavailable(html, locale, names) {
    const { CartPage } = messages(locale);
    const { notice, badge, quantity } = CartPage.unavailable;
    assert.ok(html.includes(escaped(notice)), locale);
    assert.equal(count(html, escaped(badge)), names.length, locale);
    assert.equal(count(html, escaped(quantity.replace("{quantity, number}", "1"))), names.length, locale);
    for (const name of names) assert.ok(html.includes(removeButton(locale, name)), `${locale} ${name}`);

    // Checkout stays on the page, but can't be used
    assert.match(html, new RegExp(`<button[^>]* disabled=""[^>]*>${escaped(CartPage.checkout)}</button>`), locale);
    assert.ok(!html.includes('href="/checkout"'), locale);
    assert.ok(!html.includes(CartPage.empty.title), locale);
}

async function inProduction(work) {
    const mode = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
        return await work();
    } finally {
        if (mode === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = mode;
    }
}

describe("an empty database", () => {
    test("has no menu at all, in development and in production", async () => {
        const read = async () => [await getMenu(), await getCheckoutProducts(["hawawshi"])];
        const empty = [{ products: [], categories: [] }, []];
        assert.deepEqual(await read(), empty);
        assert.deepEqual(await inProduction(read), empty);
        // What the customer layout gives the discount clock
        assert.deepEqual(getDiscountChanges(await getProducts()), []);
    });

    test("can't be ordered from, whatever the request names", async () => {
        const { status, data } = await order([cartItem({ variantId: "spicy" })]);
        assert.deepEqual([status, data.code, data.itemIndex], [422, "PRODUCT_NOT_FOUND", 0]);
        assert.equal(await prisma.order.count(), 0);
    });

    test("is said on the home and menu pages, in both languages", async () => {
        for (const locale of ["en", "ar"]) {
            const { noDishesTitle, noDishesDescription } = messages(locale).MenuPage;
            for (const [show, heading] of [[Home, "h2"], [MenuPage, "h1"]]) {
                const html = intl(locale, await show());
                assert.ok(html.includes(`<${heading}>${noDishesTitle}</${heading}>`), `${locale} ${heading}`);
                assert.ok(html.includes(noDishesDescription));
            }
        }
    });

    test("still gives the build one product address, which is not found", async () => {
        assert.deepEqual(await generateStaticParams(), [{ slug: "__placeholder__" }]);
        await assert.rejects(ProductDetails({ slug: "__placeholder__" }), { digest: /404/ });
    });

    test("offers to remove saved items instead of calling the cart empty", async () => {
        const items = [cartItem({ variantId: "spicy" }), cartItem({ productSlug: "hummus" })];
        assert.deepEqual(getCartLines(items, await getProducts()), []);
        for (const locale of ["en", "ar"]) {
            const { CartPage } = messages(locale);
            const { unknownName } = CartPage.unavailable;
            const html = await showCart(items, locale);
            assertUnavailable(html, locale, [unknownName, unknownName]);
            assert.equal(count(html, removeButton(locale, unknownName)), 2, locale);
            // Nothing to edit or count
            assert.ok(!html.includes("?edit=") && !html.includes('role="group"'), locale);
            assert.ok((await showCart([], locale)).includes(CartPage.empty.title), locale);
        }
    });

    test("that can't be read is an error, never another menu", async (t) => {
        t.mock.method(console, "error", () => {});
        await prisma.$executeRaw`ALTER TABLE "Product" RENAME TO "ProductGone"`;
        try {
            await assert.rejects(getMenu());
            await assert.rejects(getCheckoutProducts(["hawawshi"]));
            const { status, data } = await order([cartItem()]);
            assert.deepEqual([status, data], [500, { error: "Something went wrong" }]);
        } finally {
            await prisma.$executeRaw`ALTER TABLE "ProductGone" RENAME TO "Product"`;
        }
    });
});

describe("a database with a menu", () => {
    let menu, off;
    before(async () => {
        menu = await seedMenu();
        off = await addProductsThatCantBeOrdered(menu);
    });

    const find = async (slug) => (await getProducts()).find((product) => product.slug === slug);
    const setProduct = ({ id }, data) => prisma.product.update({ where: { id }, data });

    test("shows only what is published, available and in an active category, in its order", async () => {
        const { products, categories } = await getMenu();
        assert.deepEqual(categories.map(({ slug }) => slug), ["kebda", "hawawshi", "sandwiches", "by-kilo", "sides"]);
        assert.deepEqual(products.map(({ slug }) => slug), [
            "kebda", "hawawshi", "burger", "shawarma", "lamb-chops-kilo", "hummus",
            "extra-tahini", "extra-pickles", "extra-hot-sauce", "extra-cheese", "extra-fries", "extra-salad", "extra-bread",
            "unpriced", "extra-unpriced", "not-an-extra",
        ]);
        assert.deepEqual(await generateStaticParams(), products.map(({ slug }) => ({ slug })));
    });

    test("sends a product to the browser with its choices and extras, and no other ids", async () => {
        const choice = (id, nameAr, nameEn) => ({ id, nameAr, nameEn, price: 60, priceVerified: true, isAvailable: true, imageUrl: null });
        const extra = (slug, nameAr, nameEn, price) => ({ slug, nameAr, nameEn, price });
        assert.deepEqual(await find("hawawshi"), {
            slug: "hawawshi", nameAr: "حواوشي", nameEn: "Hawawshi", descriptionAr: null, descriptionEn: null, imageUrl: null,
            pricingType: "VARIANT", variantType: "OTHER", priceVerified: true, basePrice: null, isFeatured: true,
            discountPercent: null, discountStartsAt: null, discountEndsAt: null, category: { slug: "hawawshi" }, comboItems: [],
            variants: [choice(menu.hawawshi.regular, "عادي", "Regular"), choice(menu.hawawshi.spicy, "حار", "Spicy")],
            extras: [
                extra("extra-tahini", "طحينة", "Tahini", 5), extra("extra-pickles", "مخلل", "Pickles", 5),
                extra("extra-cheese", "جبنة", "Cheese", 15), extra("extra-salad", "سلطة", "Salad", 10),
            ],
        });
        // Sold out, unpriced, not an add-on and hidden extras are not offered
        assert.deepEqual((await find("shawarma")).extras.map(({ slug }) => slug), ["extra-tahini"]);
    });

    test("keeps prices nobody confirmed on the server", async () => {
        const unpriced = await find("unpriced");
        assert.deepEqual([unpriced.priceVerified, unpriced.basePrice], [false, null]);
        const { variants } = await find("shawarma");
        // The archived one is gone, the others stay as they are
        assert.deepEqual(
            variants.map(({ id, price, isAvailable }) => [id, price, isAvailable]),
            [[off.shawarma.small, 45, true], [off.shawarma.large, 70, false], [off.shawarma.family, null, true]],
        );
    });

    test("gives checkout the database ids, and also what is off", async () => {
        const [hawawshi] = await getCheckoutProducts(["hawawshi"]);
        assert.equal(hawawshi.productId, menu.hawawshi.id);
        assert.deepEqual(hawawshi.variants.map(({ id, variantId }) => [id, variantId]), [menu.hawawshi.regular, menu.hawawshi.spicy].map((id) => [id, id]));
        assert.deepEqual(hawawshi.extras.map(({ productId }) => productId), [menu.tahini.id, menu.pickles.id, menu.cheese.id, menu.salad.id]);

        const products = await getCheckoutProducts(["draft-dish", "sold-out", "hidden-dish", "not-a-product"]);
        assert.deepEqual(
            products.map(({ slug, isAvailable, categoryNameAr }) => [slug, isAvailable, categoryNameAr !== null]).sort(),
            [["draft-dish", false, true], ["hidden-dish", true, false], ["sold-out", false, true]],
        );
    });

    test("applies a discount only between its dates, on the menu and at checkout", async () => {
        const hour = 60 * 60 * 1000;
        const offer = (slug, discountStartsAt, discountEndsAt) => addProduct(menu.categories.sides, {
            slug, nameAr: slug, basePrice: 100, discountPercent: 20, discountStartsAt, discountEndsAt, displayOrder: 30,
        });
        const now = Date.now();
        const offers = [
            await offer("offer-now", new Date(now - hour), new Date(now + hour)),
            await offer("offer-later", new Date(now + hour), null),
            await offer("offer-over", null, new Date(now - hour)),
        ];
        try {
            const shown = await Promise.all(offers.map(async ({ slug }) => checkDiscount(await find(slug), now)));
            assert.deepEqual(shown.map(({ discountPercent, upcomingDiscountPercent }) => [discountPercent, upcomingDiscountPercent]), [[20, null], [null, 20], [null, null]]);

            const trusted = await getCheckoutProducts(offers.map(({ slug }) => slug));
            const items = offers.map(({ slug }) => cartItem({ productSlug: slug }));
            assert.deepEqual(priceCheckout(items, trusted, 0, now).items.map(({ unitPrice }) => unitPrice), ["80.00", "100.00", "100.00"]);

            // 0% is not a discount worth a badge
            await setProduct(offers[0], { discountPercent: 0 });
            assert.equal((await find("offer-now")).discountPercent, null);
        } finally {
            await prisma.product.deleteMany({ where: { id: { in: offers.map(({ id }) => id) } } });
        }
    });

    test("offers choices only for a product priced by choice", async () => {
        await setProduct(menu.burger, { pricingType: "FIXED", basePrice: 100 });
        try {
            assert.deepEqual((await find("burger")).variants, []);
            assert.deepEqual((await getCheckoutProducts(["burger"]))[0].variants, []);
        } finally {
            await setProduct(menu.burger, { pricingType: "VARIANT", basePrice: null });
        }
    });

    test("sends only images stored on this site", async () => {
        for (const [imageUrl, shown] of [
            ["/images/products/hummus.jpg", "/images/products/hummus.jpg"], ["https://example.com/a.jpg", null], ["//example.com/a.jpg", null], ["a.jpg", null],
        ]) {
            await setProduct(menu.hummus, { imageUrl });
            assert.equal((await find("hummus")).imageUrl, shown, imageUrl);
        }
        await setProduct(menu.hummus, { imageUrl: null });
    });

    test("shows a change on the next read", async () => {
        await setProduct(menu.hummus, { basePrice: 45 });
        try {
            assert.equal((await find("hummus")).basePrice, 45);
            assert.equal((await getCheckoutProducts(["hummus"]))[0].basePrice, 45);
        } finally {
            await setProduct(menu.hummus, { basePrice: 40 });
        }
    });

    test("never reprices a saved item that no longer fits the menu", async () => {
        const good = cartItem({ variantId: menu.hawawshi.spicy, extraSlugs: ["extra-tahini"] });
        // Each with the product its card is named after, none for one that was never public
        const saved = [
            // Choice ids of the old sample menu
            [menu.hawawshi, cartItem({ variantId: "spicy" })],
            [menu.kebda, cartItem({ productSlug: "kebda", variantId: "fino" })],
            // A choice on a product that has one price, and a weight on one that isn't sold by weight
            [menu.hummus, cartItem({ productSlug: "hummus", variantId: menu.kebda.fino })],
            [menu.hummus, cartItem({ productSlug: "hummus", weightGrams: 250 })],
            [menu.lamb, cartItem({ productSlug: "lamb-chops-kilo" })],
            [menu.lamb, cartItem({ productSlug: "lamb-chops-kilo", weightGrams: 333 })],
            [off.shawarma, cartItem({ productSlug: "shawarma", variantId: off.shawarma.large })],
            [off.shawarma, cartItem({ productSlug: "shawarma", variantId: off.shawarma.old })],
            [menu.hawawshi, cartItem({ variantId: menu.hawawshi.spicy, extraSlugs: ["extra-tahini", "extra-fries"] })],
            [null, cartItem({ productSlug: "draft-dish" })],
            // Its category was turned off
            [off.inHiddenCategory, cartItem({ productSlug: "hidden-dish" })],
        ];
        const stale = saved.map(([, item]) => item);
        const products = (await getProducts()).map((product) => checkDiscount(product, Date.now()));
        const lines = getCartLines([good, ...stale], products);
        assert.deepEqual(lines.map(({ item, unitPrice }) => [item.id, unitPrice]), [[good.id, 65]]);

        for (const locale of ["en", "ar"]) {
            const { CartPage, ProductPage } = messages(locale);
            const nameOf = (product) =>
                product ? (locale === "en" && product.nameEn) || product.nameAr : CartPage.unavailable.unknownName;
            const html = await showCart([good, ...stale], locale);
            assertUnavailable(html, locale, saved.map(([product]) => nameOf(product)));
            // One remove button for every card, the good one too
            const names = [menu.hawawshi, ...saved.map(([product]) => product)].map(nameOf);
            for (const name of names) {
                assert.equal(count(html, removeButton(locale, name)), names.filter((other) => other === name).length, `${locale} ${name}`);
            }

            // Only the good item keeps its price, edit link and quantity, and only it is in the total
            assert.equal(count(html, CartPage.unitPrice.replace("{price, number}", "65")), 1, locale);
            assert.equal(count(html, 'href="/products/hawawshi?edit='), 1, locale);
            assert.equal(count(html, "?edit="), 1, locale);
            assert.equal(count(html, 'role="group"'), 1, locale);
            assert.match(html, new RegExp(`${CartPage.total}</dt><dd[^>]*>${CartPage.price.replace("{price, number}", "65")}</dd>`), locale);

            // A weight we don't sell is left out, not shown as a missing translation
            assert.ok(html.includes(ProductPage.weights[250]), locale);
            assert.ok(!html.includes("weights."), locale);

            const orderable = await showCart([good], locale);
            assert.ok(orderable.includes('href="/checkout"'), locale);
            assert.ok(!orderable.includes(escaped(CartPage.unavailable.badge)), locale);
        }
    });
});
