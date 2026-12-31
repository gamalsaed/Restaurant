// Open or closed, as the customer's browser learns it and acts on it. The server is faked here
import assert from "node:assert/strict";
import fs from "node:fs";
import { registerHooks } from "node:module";
import { after, afterEach, beforeEach, test } from "node:test";
import { environmentManager, focusManager, onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { load, stop } from "./setup.mjs";

// The reorder server action and the toasts, so the hook can run on its own
const fakes = {
    "../_actions/reorder.actions": "export const reorder = (id) => globalThis.reorderAnswer(id);",
    sonner: "export const toast = { error: (text) => globalThis.toasts.push(text), success() {}, warning() {} };",
};
registerHooks({
    resolve: (specifier, context, next) =>
        specifier in fakes ? { url: `stub:availability:${specifier}`, shortCircuit: true } : next(specifier, context),
    load: (url, context, next) =>
        url.startsWith("stub:availability:")
            ? { format: "module", source: fakes[url.slice("stub:availability:".length)], shortCircuit: true }
            : next(url, context),
});

const feature = "features/restaurant-availability";
const customer = "app/[locale]/(customer)";
const { AvailabilityContext, availabilityOptions, useRestaurantAvailability } = await load(`${feature}/_hooks/use-restaurant-availability.ts`);
const { AvailabilityProvider } = await load(`${feature}/_components/availability-provider.tsx`);
const { AvailabilityBanner } = await load(`${feature}/_components/availability-banner.tsx`);
const { OrderingNotice } = await load(`${feature}/_components/ordering-notice.tsx`);
const { getRefusalNow } = await load(`${feature}/_services/availability-client.service.ts`);
const { availabilityKey, getAvailabilityStatus, getRefusal, showRefusal } = await load(`${feature}/_utils/availability.utils.ts`);
const { CartContext } = await load("shared/providers/cart-provider.tsx");
const { CartContent } = await load(`${customer}/cart/_components/cart-content.tsx`);
const { ProductForm } = await load(`${customer}/products/_components/product-form.tsx`);
const { addToCart, getCartCount } = await load(`${customer}/cart/_utils/cart.utils.ts`);
const { ReorderButton } = await load("features/reorder/_components/reorder-button.tsx");
const { useReorder } = await load("features/reorder/_hooks/use-reorder.ts");

const realFetch = globalThis.fetch;
const open = { isConfigured: true, nameAr: "البيضا", nameEn: null, isOpen: true, openingTime: "18:00", closingTime: "02:00", minimumOrderAmount: "0.00", currency: "EGP", timezone: "Africa/Cairo" };
const closed = { ...open, isOpen: false };
const unconfigured = { isConfigured: false, isOpen: false };
const answers = (data) => () => Response.json({ success: true, data });
const fails = () => Response.json({}, { status: 500 });

let client, requests, answer;
beforeEach(() => {
    environmentManager.setIsServer(() => false);
    client = new QueryClient();
    requests = [];
    answer = answers(open);
    globalThis.toasts = [];
    globalThis.fetch = async (url) => {
        requests.push(url);
        return answer();
    };
});
afterEach(() => {
    focusManager.setFocused(undefined);
    onlineManager.setOnline(true);
    client.clear();
});
after(() => {
    globalThis.fetch = realFetch;
    delete globalThis.reorderAnswer;
    delete globalThis.toasts;
    return stop({ $disconnect() {} });
});

// A React tree that draws nothing, so no browser is needed
async function mount(t, tree) {
    globalThis.window = globalThis;
    globalThis.HTMLIFrameElement = class {};
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    const node = { nodeType: 1, tagName: "DIV", nodeName: "DIV", namespaceURI: "http://www.w3.org/1999/xhtml", addEventListener() {} };
    const root = createRoot(Object.assign(node, { ownerDocument: { ...node, nodeType: 9 } }));
    const render = (next) => act(async () => root.render(next));
    await render(tree);
    t.after(async () => {
        await act(async () => root.unmount());
        for (const name of ["window", "HTMLIFrameElement", "IS_REACT_ACT_ENVIRONMENT"]) delete globalThis[name];
    });
    return render;
}

// The real provider with several readers, like the many products on a menu. Timers are faked
async function openProvider(t) {
    t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
    const seen = [];
    const Reader = ({ index }) => {
        seen[index] = useRestaurantAvailability();
        return null;
    };
    await mount(
        t,
        h(QueryClientProvider, { client },
            h(AvailabilityProvider, null, [0, 1, 2].map((index) => h(Reader, { key: index, index })))),
    );
    // Moves the clock, then lets the answer arrive
    async function pass(ms = 0) {
        await act(async () => t.mock.timers.tick(ms));
        for (let turn = 0; turn < 5; turn++) {
            await act(async () => {
                await new Promise(setImmediate);
                t.mock.timers.tick(1);
            });
        }
    }
    await pass();
    return { seen, pass, state: () => seen[0] };
}

test("the status comes from the last answer", () => {
    assert.equal(getAvailabilityStatus(undefined, false), "loading");
    assert.equal(getAvailabilityStatus(undefined, true), "unavailable");
    assert.equal(getAvailabilityStatus(unconfigured, false), "unconfigured");
    assert.equal(getAvailabilityStatus(open, true), "open");
    assert.equal(getAvailabilityStatus(closed, false), "closed");
    assert.deepEqual([open, closed, unconfigured].map(getRefusal), [undefined, "RESTAURANT_CLOSED", "RESTAURANT_NOT_CONFIGURED"]);
});

test("it is checked every 30 seconds, and on focus and reconnect", () => {
    const { queryKey, refetchInterval, refetchIntervalInBackground, refetchOnWindowFocus, refetchOnReconnect, retry } = availabilityOptions;
    assert.deepEqual(queryKey, availabilityKey);
    assert.equal(refetchInterval, 30_000);
    assert.notEqual(refetchIntervalInBackground, true);
    assert.deepEqual([refetchOnWindowFocus, refetchOnReconnect, retry], ["always", "always", 1]);
});

test("one request serves every reader, and closing and reopening reach all of them", async (t) => {
    const { seen, pass, state } = await openProvider(t);
    assert.equal(requests.length, 1);
    assert.deepEqual(seen.map(({ status }) => status), ["open", "open", "open"]);
    assert.deepEqual([state().openingTime, state().closingTime, state().isOpen], ["18:00", "02:00", true]);

    // Another part of the app: a change of opening state must not load it again
    client.setQueryData(["menu"], []);

    answer = answers(closed);
    await pass(30_000);
    assert.equal(requests.length, 2);
    assert.deepEqual(seen.map(({ status }) => status), ["closed", "closed", "closed"]);
    assert.equal(state().isOpen, false);

    answer = answers(unconfigured);
    await pass(30_000);
    assert.deepEqual([state().status, state().isConfigured, state().openingTime], ["unconfigured", false, null]);

    answer = answers(open);
    await pass(30_000);
    assert.deepEqual([state().status, state().isOpen, requests.length], ["open", true, 4]);
    assert.ok(requests.every((url) => url === "/api/restaurant/settings"));
    assert.equal(client.getQueryState(["menu"]).isInvalidated, false);
});

test("a hidden tab stops checking, and coming back or reconnecting checks at once", async (t) => {
    const { pass, state } = await openProvider(t);

    focusManager.setFocused(false);
    await pass(90_000);
    assert.equal(requests.length, 1);

    answer = answers(closed);
    await act(async () => focusManager.setFocused(true));
    await pass();
    assert.deepEqual([requests.length, state().status], [2, "closed"]);

    answer = answers(open);
    await act(async () => {
        onlineManager.setOnline(false);
        onlineManager.setOnline(true);
    });
    await pass();
    assert.deepEqual([requests.length, state().status], [3, "open"]);
});

test("a failed first check says so, and a later failure keeps the last answer", async (t) => {
    answer = fails;
    const { pass, state } = await openProvider(t);
    assert.deepEqual([state().status, state().isLoading, state().isOpen], ["loading", true, false]);

    await pass(1_000);
    assert.deepEqual([state().status, state().isError, state().isOpen], ["unavailable", true, false]);

    answer = answers(closed);
    await act(async () => void state().refetch());
    await pass();
    assert.equal(state().status, "closed");

    answer = fails;
    await pass(30_000);
    await pass(1_000);
    assert.deepEqual([state().status, state().isError], ["closed", true]);
});

test("a refusal from the server is shown without waiting for the next check", async () => {
    const saved = () => client.getQueryData(availabilityKey);
    client.setQueryData(availabilityKey, open);

    showRefusal(client, "cartChanged");
    assert.deepEqual(saved(), open);
    showRefusal(client, "RESTAURANT_CLOSED");
    assert.deepEqual(saved(), closed);
    assert.equal(client.getQueryState(availabilityKey).isInvalidated, true);
    showRefusal(client, "RESTAURANT_NOT_CONFIGURED");
    assert.deepEqual(saved(), unconfigured);
});

test("the last check before an order asks the server now", async () => {
    answer = answers(closed);
    assert.equal(await getRefusalNow(client), "RESTAURANT_CLOSED");
    assert.deepEqual(client.getQueryData(availabilityKey), closed);
    answer = answers(open);
    assert.equal(await getRefusalNow(client), undefined);
    assert.equal(requests.length, 2);

    // No answer: the server checks the order again anyway
    answer = fails;
    assert.equal(await getRefusalNow(client), undefined);
    assert.deepEqual(client.getQueryData(availabilityKey), open);
});

const messages = (locale) => JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)));
const getText = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();
const availability = (status) => ({
    status,
    isOpen: status === "open",
    isConfigured: status !== "unconfigured",
    isLoading: status === "loading",
    isError: status === "unavailable",
    openingTime: "18:00",
    closingTime: "02:00",
    refetch: async () => {},
});

const item = { productSlug: "salad", variantId: null, weightGrams: null, extraSlugs: [], customerNotes: "", quantity: 2 };
const cart = addToCart([], item);
const salad = {
    slug: "salad", nameAr: "سلطة", nameEn: "Salad", descriptionAr: null, descriptionEn: null, imageUrl: null,
    pricingType: "FIXED", variantType: null, priceVerified: true, basePrice: 50, isFeatured: false,
    discountPercent: null, discountStartsAt: null, discountEndsAt: null, category: { slug: "sides" }, variants: [], extras: [],
};
const cartValue = (items, changes) => ({
    items, count: getCartCount(items), isLoaded: true,
    addItem() {}, setQuantity() {}, removeItem() {}, removeItems: () => true, reloadCart: () => items, ...changes,
});
const tree = (status, node, { locale = "en", cartContext = cartValue(cart) } = {}) =>
    h(NextIntlClientProvider, { locale, messages: messages(locale), timeZone: "UTC" },
        h(QueryClientProvider, { client },
            h(CartContext, { value: cartContext },
                h(AvailabilityContext, { value: availability(status) }, node))));
const render = (status, node, options) => renderToStaticMarkup(tree(status, node, options));

const buttons = (html) => html.match(/<button[\s\S]*?<\/button>/g) ?? [];
const labelled = (html, label) => buttons(html).find((button) => button.includes(`aria-label="${label}"`));
const saying = (html, text) => buttons(html).find((button) => getText(button).includes(text));
const isDisabled = (button) => button.includes(' disabled=""');

test("the banner and the notice explain why, in both languages", () => {
    for (const locale of ["ar", "en"]) {
        const { banner, notice, retry } = messages(locale).RestaurantAvailability;
        for (const status of ["closed", "unconfigured", "unavailable"]) {
            const text = getText(render(status, h(AvailabilityBanner), { locale }));
            assert.ok(text.includes(banner[status].title) && text.includes(banner[status].description), `${locale} ${status}`);
            assert.equal(text.includes(retry), status === "unavailable");
            assert.ok(getText(render(status, h(OrderingNotice), { locale })).includes(notice[status]));
        }
        for (const status of ["open", "loading"]) {
            assert.equal(getText(render(status, h(AvailabilityBanner), { locale })), "");
            assert.equal(render(status, h(OrderingNotice), { locale }), "");
        }
    }
    // The hours are shown as they were typed, whatever timezone the browser is in
    assert.match(getText(render("closed", h(AvailabilityBanner))), /from 6:00\sPM to 2:00\sAM/);
});

test("a closed restaurant keeps the cart, and allows less and remove but not more or checkout", () => {
    const page = h(CartContent, { products: [salad], hiddenProducts: [] });
    for (const locale of ["ar", "en"]) {
        const { CartPage, ProductPage, RestaurantAvailability } = messages(locale);
        for (const status of ["closed", "unconfigured", "unavailable", "loading"]) {
            const html = render(status, page, { locale });
            assert.ok(html.includes(locale === "en" ? "Salad" : "سلطة"), status);
            assert.ok(isDisabled(saying(html, CartPage.checkout)), status);
            assert.ok(!html.includes('href="/checkout"'));
            assert.ok(isDisabled(labelled(html, ProductPage.increase)), status);
            assert.ok(!isDisabled(labelled(html, ProductPage.decrease)), status);
            assert.ok(!isDisabled(labelled(html, CartPage.removeProduct.replace("{name}", locale === "en" ? "Salad" : "سلطة"))));
            if (status !== "loading") assert.ok(getText(html).includes(RestaurantAvailability.notice[status]));
        }
        const reopened = render("open", page, { locale });
        assert.ok(reopened.includes('href="/checkout"'));
        assert.ok(!isDisabled(labelled(reopened, ProductPage.increase)));
    }
});

test("a product can only be added while open", () => {
    const form = h(ProductForm, {
        product: salad, options: [], selected: undefined, onSelectedChange() {}, isOverlay: true, onSaved() {},
    });
    for (const locale of ["ar", "en"]) {
        const { ProductPage, RestaurantAvailability } = messages(locale);
        for (const status of ["closed", "unconfigured", "unavailable", "loading"]) {
            const button = saying(render(status, form, { locale }), RestaurantAvailability.button[status]);
            assert.ok(button && isDisabled(button), `${locale} ${status}`);
        }
        assert.ok(!isDisabled(saying(render("open", form, { locale }), ProductPage.addToCart)));
    }
});

test("reordering is off with a reason while closed", () => {
    const button = h(ReorderButton, { orderId: "o1" });
    for (const locale of ["ar", "en"]) {
        const { OrderTrackingPage, RestaurantAvailability } = messages(locale);
        const html = render("closed", button, { locale });
        assert.ok(isDisabled(saying(html, OrderTrackingPage.reorder.button)));
        assert.ok(getText(html).includes(RestaurantAvailability.notice.closed));
        assert.ok(!isDisabled(saying(render("open", button, { locale }), OrderTrackingPage.reorder.button)));
    }
});

// The reorder hook, with what it adds to the cart
async function openReorder(t) {
    const added = [];
    let calls = 0, finish, hook;
    globalThis.reorderAnswer = () => {
        calls++;
        return new Promise((resolve) => (finish = resolve));
    };
    function Probe() {
        hook = useReorder("o1");
        return null;
    }
    const cartContext = cartValue([], { addItem: (item) => added.push(item) });
    const at = (status) => tree(status, h(Probe), { cartContext });
    const show = await mount(t, at("open"));
    // Once for the mutation, once for the state it sets
    async function settle() {
        for (let turn = 0; turn < 2; turn++) await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    }
    return {
        added,
        calls: () => calls,
        hook: () => hook,
        show: (status) => show(at(status)),
        async start() {
            await act(async () => hook.start());
            await settle();
        },
        async answer(result) {
            await act(async () => finish(result));
            await settle();
        },
    };
}
const found = { error: null, items: [item], unavailable: [] };

test("reordering while closed asks for nothing", async (t) => {
    const reorder = await openReorder(t);
    await reorder.show("closed");
    await reorder.start();
    assert.equal(reorder.calls(), 0);

    await reorder.show("open");
    await reorder.start();
    assert.equal(reorder.calls(), 1);
    await reorder.answer(found);
    assert.deepEqual(reorder.added, [item]);
});

test("an answer that arrives after closing adds nothing", async (t) => {
    const reorder = await openReorder(t);
    await reorder.start();
    await reorder.show("closed");
    await reorder.answer(found);

    assert.deepEqual(reorder.added, []);
    assert.deepEqual(globalThis.toasts, [messages("en").RestaurantAvailability.notice.closed]);
});

test("a question opened before closing can't be confirmed until it reopens", async (t) => {
    const reorder = await openReorder(t);
    await reorder.start();
    // A price change is asked about first
    await reorder.answer({ ...found, priceChanges: [] });
    assert.ok(reorder.hook().review);

    await reorder.show("closed");
    await act(async () => reorder.hook().confirm());
    assert.deepEqual(reorder.added, []);
    assert.ok(reorder.hook().review);

    await reorder.show("open");
    await act(async () => reorder.hook().confirm());
    assert.deepEqual(reorder.added, [item]);
    assert.equal(reorder.hook().review, null);
});
