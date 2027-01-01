// The new parts of the customer site: contact details from the settings, the cart bar, the menu by category, the card,
// and the bar with the price under the choices of a product
import assert from "node:assert/strict";
import fs from "node:fs";
import { after, beforeEach, test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { prisma } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const customer = "app/[locale]/(customer)";
const { CartContext } = await load("shared/providers/cart-provider.tsx");
const { getContact } = await load(`${customer}/_services/contact.service.ts`);
const { getWhatsAppUrl } = await load(`${customer}/_utils/contact.utils.ts`);
const { OpeningHours } = await load(`${customer}/_components/opening-hours.tsx`);
const { ProductCard } = await load(`${customer}/_components/product-card.tsx`);
const { CartBar } = await load(`${customer}/cart/_components/cart-bar.tsx`);
const { MenuSection } = await load(`${customer}/menu/_components/menu-section.tsx`);
const { ProductChoices } = await load(`${customer}/products/_components/product-choices.tsx`);
const { AvailabilityContext } = await load("features/restaurant-availability/_hooks/use-restaurant-availability.ts");
const { Hero } = await load("shared/components/home/hero.tsx");

beforeEach(() => prisma.restaurantSettings.deleteMany());
after(() => stop(prisma));

const messages = (locale) => JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)));
const render = (node, { locale = "en", items = [] } = {}) =>
    renderToStaticMarkup(
        h(NextIntlClientProvider, { locale, messages: messages(locale), timeZone: "Africa/Cairo" }, h(CartContext, { value: { items } }, node)),
    ).replaceAll("&#x27;", "'");
const getText = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

const product = (slug, nameEn, changes) => ({
    slug, nameAr: `${nameEn} ع`, nameEn, descriptionAr: null, descriptionEn: null, imageUrl: null, pricingType: "FIXED", variantType: null,
    priceVerified: true, basePrice: 50, isFeatured: false, discountPercent: null, discountStartsAt: null, discountEndsAt: null,
    category: { slug: "sides" }, variants: [], extras: [], ...changes,
});
const salad = product("salad", "Salad");
const liver = product("liver", "Liver", { basePrice: 60, isFeatured: true, category: { slug: "kebda" } });
const cartItem = (productSlug, quantity) => ({
    id: productSlug, productSlug, variantId: null, weightGrams: null, extraSlugs: [], customerNotes: null, quantity,
});

test("the contact details are the ones in the settings, and what is empty stays empty", async () => {
    const empty = { phoneNumber: null, addressAr: null, addressEn: null, hours: null };
    assert.deepEqual(await getContact(), empty);

    // The database wants both times or none
    await prisma.restaurantSettings.create({ data: { nameAr: "Test", phoneNumber: "", addressAr: "شارع" } });
    assert.deepEqual(await getContact(), { ...empty, addressAr: "شارع" });

    await prisma.restaurantSettings.updateMany({ data: { phoneNumber: "01000000001", addressEn: "Street", openingTime: "12:00", closingTime: "02:00" } });
    assert.deepEqual(await getContact(), {
        phoneNumber: "01000000001", addressAr: "شارع", addressEn: "Street", hours: { opening: "12:00", closing: "02:00" },
    });
});

test("the hours are written as they were typed", () => {
    assert.match(render(h(OpeningHours, { opening: "12:00", closing: "02:00" })), /12:00\sPM to 2:00\sAM/);
});

test("only an Egyptian mobile gets a WhatsApp link", () => {
    for (const phone of ["01012345678", "201012345678", "+201012345678"]) {
        assert.equal(getWhatsAppUrl(phone), "https://wa.me/201012345678", phone);
    }
    for (const phone of ["19019", "0223456789", "+4915112345678"]) assert.equal(getWhatsAppUrl(phone), null, phone);
});

test("the cart bar counts and adds up only what can be ordered, and is gone without it", () => {
    const bar = h(CartBar, { products: [salad, liver] });
    assert.equal(render(bar), "");
    assert.equal(render(bar, { items: [cartItem("gone", 2)] }), "");

    const html = render(bar, { items: [cartItem("salad", 2), cartItem("liver", 1), cartItem("gone", 4)] });
    assert.ok(html.includes('href="/cart"'));
    assert.ok(getText(html).includes("3 items · EGP 160"), getText(html));
    const arabic = getText(render(bar, { items: [cartItem("salad", 2)], locale: "ar" }));
    assert.ok(arabic.includes("صنفين") && arabic.includes(messages("ar").CartPage.bar));
});

test("the whole menu is shown by category, with the featured dishes first", () => {
    const categories = [
        { slug: "sides", nameAr: "إضافات", nameEn: "Sides" },
        { slug: "kebda", nameAr: "كبدة", nameEn: null },
    ];
    const titles = (products) =>
        [...render(h(MenuSection, { products, categories })).matchAll(/<h2[^>]*>(.*?)<\/h2>/g)].map(([, title]) => title);
    const { featured } = messages("en").MenuPage;
    // A category without an English name keeps its Arabic one
    assert.deepEqual(titles([salad, liver]), [featured, "Sides", "كبدة"]);
    // A title with nothing under it is left out
    assert.deepEqual(titles([salad]), ["Sides"]);
});

test("the place the menu scrolls back to is right above the category buttons, and doesn't move with them", () => {
    const html = render(h(MenuSection, { products: [salad], categories: [{ slug: "sides", nameAr: "إضافات", nameEn: "Sides" }] }));
    const [, mark, buttons] = html.match(/<div class="([^"]*)"><\/div><div role="group"[^>]*class="([^"]*)"/);
    assert.ok(buttons.split(" ").includes("sticky"));
    assert.ok(!mark.includes("sticky"));
});

test("a product card has one named link to its product", () => {
    const html = render(h(ProductCard, { product: salad }));
    assert.equal(html.split("<a ").length - 1, 1);
    assert.ok(html.includes('href="/products/salad"'));
    assert.ok(html.includes(`aria-label="${messages("en").ProductCard.customizeProduct.replace("{name}", "Salad")}"`));
});

test("the hero keeps every line of its title", () => {
    const title = (text) =>
        render(h(Hero, { eyebrow: "a", title: text, description: "d", buttonText: "Go", href: "/menu", fallback: { url: "/images/hero.jpg", alt: "" } }))
            .match(/<h1[^>]*>(.*?)<\/h1>/s)[1].replace(/<[^>]*>/g, "");
    for (const text of ["One", "One\ntwo", "One\ntwo\nthree"]) assert.equal(title(text), text);
});

// ---------- The price and the button under the choices ----------

const choose = (data, { status = "open", ...props } = {}, options) =>
    render(
        h(AvailabilityContext, { value: { status, isOpen: status === "open", openingTime: null, closingTime: null, refetch: async () => {} } },
            h(ProductChoices, { product: data, category: undefined, isOverlay: true, onSaved() {}, ...props })),
        options,
    );
// Everything from the bar on. It is the last thing in the form
const barOf = (html) => {
    const start = html.search(/<div class="sticky bottom-0/);
    return start === -1 ? null : html.slice(start);
};
// The last one, after less and more
const mainButton = (html) => barOf(html).match(/<button.*?<\/button>/gs).at(-1);
const isOff = (button) => button.includes(' disabled=""');

test("the bar stays on screen with the total, the quantity and the button, after the last choice", () => {
    for (const isOverlay of [true, false]) {
        const html = choose(salad, { isOverlay });
        const bar = barOf(html);
        assert.ok(html.indexOf("<textarea") < html.indexOf(bar));
        const { total, addToCart, increase, decrease } = messages("en").ProductPage;
        assert.match(bar, /<p role="status"/);
        assert.ok(getText(bar).includes(total.replace("{total, number}", "50")));
        for (const label of [increase, decrease]) assert.ok(bar.includes(`aria-label="${label}"`), label);
        assert.ok(getText(mainButton(html)).includes(addToCart));
        assert.ok(!isOff(mainButton(html)));
        // A card that hides what goes past its edges would stop the bar from sticking
        const card = html.match(/<div[^>]*data-slot="card"[^>]*>/g).at(-1);
        assert.ok(card.includes("overflow-visible") && !card.includes("overflow-hidden"), card);
    }
});

test("the total in the bar follows the choice, the extras, the quantity and the discount", () => {
    const sauce = { slug: "sauce", nameAr: "صوص", nameEn: "Sauce", price: 5 };
    const edited = { ...cartItem("salad", 3), extraSlugs: ["sauce"] };
    const bar = (data, props) => getText(barOf(choose(data, props)));
    // 3 x (100 - 10% + 5), and the old 3 x 105 next to it
    const sale = bar(product("salad", "Salad", { basePrice: 100, discountPercent: 10, extras: [sauce] }), { editedItem: edited });
    assert.ok(sale.includes("EGP 285") && sale.includes("EGP 315"), sale);
    assert.ok(sale.includes(messages("en").ProductPage.saveChanges));

    const size = (id, price, isAvailable) => ({ id, nameAr: id, nameEn: id, price, priceVerified: true, isAvailable, imageUrl: null });
    const sizes = { pricingType: "VARIANT", variantType: "SIZE", basePrice: null };
    // Starts on the first one that is available
    assert.ok(bar(product("rice", "Rice", { ...sizes, variants: [size("small", 20, false), size("big", 35, true)] })).includes("EGP 35"));
    // One kilo, like the price on the card
    assert.ok(bar(product("lamb", "Lamb", { pricingType: "WEIGHT", basePrice: 620 })).includes("EGP 620"));
});

test("the button in the bar says why it is off", () => {
    for (const locale of ["ar", "en"]) {
        for (const status of ["closed", "unconfigured", "unavailable", "loading"]) {
            const button = mainButton(choose(salad, { status }, { locale }));
            assert.ok(isOff(button) && getText(button).includes(messages(locale).RestaurantAvailability.button[status]), `${locale} ${status}`);
        }
    }

    // An item from the cart, with a choice that ran out since
    const gone = { id: "big", nameAr: "كبير", nameEn: "Big", price: 35, priceVerified: true, isAvailable: false, imageUrl: null };
    const html = choose(product("rice", "Rice", { pricingType: "VARIANT", variantType: "SIZE", basePrice: null, variants: [gone] }), {
        editedItem: { ...cartItem("rice", 1), variantId: "big" },
    });
    const button = mainButton(html);
    assert.ok(isOff(button));
    const [, reason] = button.match(/aria-describedby="([^"]*)"/);
    assert.ok(html.includes(`id="${reason}"`) && !barOf(html).includes(`id="${reason}"`));
});

test("a product without a confirmed price has a notice and no bar", () => {
    const html = choose(product("new", "New", { priceVerified: false }));
    assert.equal(barOf(html), null);
    assert.ok(getText(html).includes(messages("en").ProductPage.pendingNotice));
});
