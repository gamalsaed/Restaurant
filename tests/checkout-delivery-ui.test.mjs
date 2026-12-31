// Checkout in the browser with a delivery quote: asking for it, showing it and sending it with the
// order, and what the address screens say about delivery. The server is faked here. There is no DOM, so clicks inside the form are not covered
import assert from "node:assert/strict";
import fs from "node:fs";
import { after, afterEach, beforeEach, test } from "node:test";
import { environmentManager, MutationObserver, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { load, stop } from "./setup.mjs";

const page = "app/[locale]/(customer)/checkout";
const { fetchDeliveryQuote } = await load(`${page}/_services/delivery-quote-client.service.ts`);
const { useDeliveryQuote, getQuoteKey } = await load(`${page}/_hooks/use-delivery-quote.ts`);
const { placeOrderOptions } = await load(`${page}/_hooks/use-place-order.ts`);
const { OrderSummary } = await load(`${page}/_components/order-summary.tsx`);
const { CheckoutForm } = await load(`${page}/_components/checkout-form.tsx`);
const { PlaceOrderErrorAlert } = await load(`${page}/_components/place-order-error.tsx`);
const { getFormValues } = await load(`${page}/_utils/checkout.ts`);
const { DeliveryStatusMessage } = await load("shared/components/address-editor/delivery-status-message.tsx");
const { getProblem, PlaceOrderError } = await load(`${page}/_utils/place-order.utils.ts`);
const { addToCart } = await load("app/[locale]/(customer)/cart/_utils/cart.utils.ts");
const { AvailabilityContext } = await load("features/restaurant-availability/_hooks/use-restaurant-availability.ts");
const { availabilityKey } = await load("features/restaurant-availability/_utils/availability.utils.ts");

const realFetch = globalThis.fetch;
const version = "2026-01-01T00:00:00.000Z";
const newerVersion = "2026-02-01T00:00:00.000Z";
const home = { id: "a1", label: "Home", formattedAddress: "12 Test Street", buildingNumber: "12", deliveryFee: 20, version };
const work = { ...home, id: "a2", label: "Work", formattedAddress: "9 Other Street" };
const quoteData = (changes) => ({ addressId: "a1", addressVersion: version, pricingSource: "DISTANCE", distanceMeters: 12345, deliveryFee: "63.00", ...changes });
const quoted = (changes) => () => Response.json({ success: true, data: quoteData(changes) });
const refuses = (status, data = {}) => () => Response.json({ error: "private server text", ...data }, { status });

let client, requests, answer, storage;
beforeEach(() => {
    environmentManager.setIsServer(() => false);
    client = new QueryClient();
    requests = [];
    answer = quoted();
    storage = new Map();
    globalThis.localStorage = {
        getItem: (key) => storage.get(key) ?? null,
        setItem: (key, value) => void storage.set(key, String(value)),
        removeItem: (key) => void storage.delete(key),
    };
    // One tab only here, so every lock is free. Two tabs are covered in checkout-ui.test.mjs
    Object.defineProperty(navigator, "locks", {
        configurable: true,
        value: { request: async (name, options, run) => run({ name }) },
    });
    globalThis.fetch = async (url, { signal, ...request }) => {
        requests.push({ url, ...request, body: JSON.parse(request.body) });
        signal.throwIfAborted();
        return answer(requests.at(-1));
    };
});
afterEach(() => client.clear());
after(() => {
    globalThis.fetch = realFetch;
    delete globalThis.localStorage;
    delete navigator.locks;
    return stop({ $disconnect() {} });
});

// ---------- Asking for the quote ----------

const ask = (id = "a1", signal = new AbortController().signal) => fetchDeliveryQuote(id, signal);
const failsWith = (promise, problem) => assert.rejects(promise, (error) => getProblem(error) === problem);

test("only the address id is sent, and the answer comes back as it is", async () => {
    assert.deepEqual(await ask(), quoteData());
    const [{ url, method, headers, body }] = requests;
    assert.deepEqual([url, method, headers, body], ["/api/checkout/delivery-quote", "POST", { "Content-Type": "application/json" }, { addressId: "a1" }]);
});

test("an answer for another address, or a broken one, never becomes a fee", async () => {
    for (const reply of [
        quoted({ addressId: "a2" }),
        quoted({ addressVersion: undefined }),
        quoted({ deliveryFee: "62.5" }),
        quoted({ distanceMeters: -1 }),
        () => new Response("<html>"),
        () => {
            throw new TypeError("Failed to fetch");
        },
    ]) {
        answer = reply;
        await failsWith(ask(), "quoteFailed");
    }
});

test("a refusal keeps its own message", async () => {
    for (const [reply, problem] of [
        [refuses(401), "signedOut"],
        [refuses(403), "notAllowed"],
        [refuses(404, { code: "not-found" }), "not-found"],
        [refuses(422, { code: "outside" }), "outside"],
        [refuses(422, { code: "NO_ROUTE" }), "NO_ROUTE"],
        [refuses(422, { code: "RESTAURANT_CLOSED" }), "RESTAURANT_CLOSED"],
        [refuses(429, { code: "ROUTING_RATE_LIMITED" }), "ROUTING_RATE_LIMITED"],
        [refuses(503, { code: "ROUTING_TIMEOUT" }), "ROUTING_TIMEOUT"],
        [refuses(500, { code: "DELIVERY_PRICING_UNAVAILABLE" }), "DELIVERY_PRICING_UNAVAILABLE"],
        [refuses(500, { code: "SOMETHING_NEW" }), "quoteFailed"],
        [refuses(502), "quoteFailed"],
    ]) {
        answer = reply;
        await failsWith(ask(), problem);
    }
});

test("a cancelled question is not reported as a failure", async () => {
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(ask("a1", controller.signal), { name: "AbortError" });
});

// The real hook in a tree that draws nothing
async function openQuote(t) {
    globalThis.window = globalThis;
    globalThis.HTMLIFrameElement = class {};
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    let result;
    function Probe({ userId, address }) {
        result = useDeliveryQuote(userId, address);
        return null;
    }
    const node = { nodeType: 1, tagName: "DIV", nodeName: "DIV", namespaceURI: "http://www.w3.org/1999/xhtml", addEventListener() {} };
    const root = createRoot(Object.assign(node, { ownerDocument: { ...node, nodeType: 9 } }));
    t.after(async () => {
        await act(async () => root.unmount());
        for (const name of ["window", "HTMLIFrameElement", "IS_REACT_ACT_ENVIRONMENT"]) delete globalThis[name];
    });
    async function until(check) {
        for (let attempt = 0; attempt < 100 && !check(); attempt++) {
            await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
        }
        assert.ok(check(), "it never happened");
    }
    return {
        quote: () => result,
        until,
        show: (address, { userId = "u1", isOpen = true } = {}) =>
            act(async () =>
                root.render(
                    h(QueryClientProvider, { client },
                        h(AvailabilityContext, { value: { status: isOpen ? "open" : "closed", isOpen } },
                            h(Probe, { userId, address }))),
                ),
            ),
    };
}

test("nothing is asked for a guest, without an address or while closed", async (t) => {
    const hook = await openQuote(t);
    // null, because undefined would fall back to the default customer
    await hook.show(home, { userId: null });
    await hook.show(undefined);
    await hook.show(home, { isOpen: false });
    assert.equal(requests.length, 0);
    assert.equal(hook.quote().data, undefined);
});

test("picking another address drops the old fee, and its late answer is ignored", async (t) => {
    const waiting = [];
    answer = () => new Promise((resolve) => waiting.push(resolve));
    const hook = await openQuote(t);

    await hook.show(home);
    await hook.until(() => waiting.length === 1);
    assert.equal(hook.quote().isFetching, true);
    await hook.show(work);
    await hook.until(() => waiting.length === 2);
    assert.equal(hook.quote().data, undefined);

    await act(async () => waiting[1](quoted({ addressId: "a2", deliveryFee: "90.00" })()));
    await hook.until(() => hook.quote().data);
    await act(async () => waiting[0](quoted()()));
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    assert.deepEqual([hook.quote().data.addressId, hook.quote().data.deliveryFee], ["a2", "90.00"]);
});

test("an edited address is asked about again, the same one isn't", async (t) => {
    const hook = await openQuote(t);
    await hook.show(home);
    await hook.until(() => hook.quote().data);
    await hook.show({ ...home });
    assert.equal(requests.length, 1);

    answer = quoted({ addressVersion: newerVersion, deliveryFee: "40.00" });
    await hook.show({ ...home, version: newerVersion });
    await hook.until(() => hook.quote().data?.deliveryFee === "40.00");
    assert.equal(requests.length, 2);
});

test("a fee worked out for a newer address is not shown under the old one", async (t) => {
    client.setQueryData(["addresses", "u1"], [home]);
    answer = quoted({ addressVersion: newerVersion });
    const hook = await openQuote(t);
    await hook.show(home);
    await hook.until(() => hook.quote().error);

    assert.equal(getProblem(hook.quote().error), "DELIVERY_ADDRESS_CHANGED");
    assert.equal(hook.quote().data, undefined);
    assert.equal(client.getQueryState(["addresses", "u1"]).isInvalidated, true);
});

test("a failure is not retried on its own, and asking again works", async (t) => {
    answer = refuses(503, { code: "ROUTING_UNAVAILABLE" });
    const hook = await openQuote(t);
    await hook.show(home);
    await hook.until(() => hook.quote().error);
    assert.equal(getProblem(hook.quote().error), "ROUTING_UNAVAILABLE");
    assert.equal(requests.length, 1);

    answer = quoted();
    await act(async () => void hook.quote().refetch());
    await hook.until(() => hook.quote().data);
    assert.deepEqual([requests.length, hook.quote().error], [2, null]);
});

test("a refusal also updates the opening state or the addresses", async (t) => {
    client.setQueryData(availabilityKey, { isConfigured: true, isOpen: true });
    client.setQueryData(["addresses", "u1"], [home]);
    answer = refuses(422, { code: "RESTAURANT_CLOSED" });
    const hook = await openQuote(t);
    await hook.show(home);
    await hook.until(() => hook.quote().error);
    assert.equal(client.getQueryData(availabilityKey).isOpen, false);
    assert.equal(client.getQueryState(["addresses", "u1"]).isInvalidated, false);

    answer = refuses(422, { code: "outside" });
    await hook.show(work);
    await hook.until(() => getProblem(hook.quote().error ?? new Error()) === "outside");
    assert.equal(client.getQueryState(["addresses", "u1"]).isInvalidated, true);
});

// ---------- Sending the order ----------

const items = addToCart([], { productSlug: "hawawshi", variantId: "v1", weightGrams: null, extraSlugs: [], customerNotes: null, quantity: 1 });
const values = { ...getFormValues(), addressId: "a1", buildingNumber: "12" };
const seen = { expectedDeliveryFee: "63.00", expectedAddressVersion: version };
const send = (delivery) =>
    new MutationObserver(client, placeOrderOptions(client, { userId: "u1", getLatestItems: () => items, removeItems: () => true }))
        .mutate({ values, items, ...delivery });
const submissions = () => JSON.parse(storage.get("checkout-submission:u1") ?? "[]");
const noAnswer = () => {
    throw new TypeError("Failed to fetch");
};

test("a new order waits for the fee and the reviewed address", async () => {
    for (const blockedBy of ["noQuote", "DELIVERY_ADDRESS_CHANGED", "not-found"]) {
        await failsWith(send({ ...seen, blockedBy }), blockedBy);
    }
    assert.equal(requests.length, 0);
    assert.deepEqual(submissions(), []);
});

test("an order that got no answer can still be sent again while blocked, with the same key", async () => {
    answer = noAnswer;
    await failsWith(send(seen), "noAnswer");
    const [{ submissionKey }] = submissions();

    // A new fee or address version on the screen doesn't make it another order
    await failsWith(send({ expectedDeliveryFee: "70.00", expectedAddressVersion: newerVersion }), "noAnswer");
    await failsWith(send({ blockedBy: "noQuote" }), "noAnswer");

    assert.deepEqual(requests.map(({ body }) => body.submissionKey), [submissionKey, submissionKey, submissionKey]);
    assert.deepEqual(
        requests.map(({ body }) => [body.expectedDeliveryFee, body.expectedAddressVersion]),
        [["63.00", version], ["70.00", newerVersion], [undefined, undefined]],
    );
});

test("a changed fee or address ends the key and loads both again", async () => {
    for (const code of ["DELIVERY_FEE_CHANGED", "DELIVERY_ADDRESS_CHANGED"]) {
        const quoteKey = [...getQuoteKey("u1"), "a1", version, 20];
        client.setQueryData(["addresses", "u1"], [home]);
        client.setQueryData(quoteKey, quoteData());
        answer = refuses(409, { code });

        await failsWith(send(seen), code);
        assert.equal(client.getQueryState(["addresses", "u1"]).isInvalidated, true, code);
        // The old fee leaves the screen, so the new one has to be seen before the next try
        assert.equal(client.getQueryData(quoteKey), undefined, code);
        assert.deepEqual(submissions(), [], code);
    }
});

test("an order the database could not save keeps its key and the fee on screen", async () => {
    const quoteKey = [...getQuoteKey("u1"), "a1", version, 20];
    client.setQueryData(quoteKey, quoteData());
    answer = refuses(409, { code: "ORDER_NOT_SAVED" });

    await failsWith(send(seen), "ORDER_NOT_SAVED");
    assert.equal(submissions().length, 1);
    assert.deepEqual(client.getQueryData(quoteKey), quoteData());
});

// ---------- What is shown ----------

const messages = (locale) => JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)));
const intl = (locale, element) =>
    renderToStaticMarkup(h(NextIntlClientProvider, { locale, messages: messages(locale), timeZone: "UTC" }, h(QueryClientProvider, { client }, element)));
const getText = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();
const lines = [{ id: "1", name: "Hawawshi", quantity: 2, total: 120 }];
const summary = (locale, delivery) =>
    intl(locale, h(OrderSummary, {
        lines,
        delivery: { isLoading: false, needsAddress: false, error: null, canRecover: false, onRetry() {}, ...delivery },
    }));

// The distance comes with the quote, the customer only sees the money
function assertNoDistance(shown, locale, where) {
    const format = (value) => new Intl.NumberFormat(locale).format(value);
    for (const distance of [format(12345), "12345", format(12.3), " km", "كم "]) {
        assert.ok(!shown.includes(distance), `${where} ${locale}: ${distance}`);
    }
}

test("a distance quote shows subtotal, fee, total and the map credit, never the distance", () => {
    for (const locale of ["en", "ar"]) {
        const t = messages(locale).CheckoutPage.summary;
        const number = (value) => new Intl.NumberFormat(locale).format(value);
        const html = summary(locale, { quote: quoteData() });
        const text = getText(html);
        for (const words of [t.subtotal, number(120), t.delivery, number(63), t.total, number(183)]) {
            assert.ok(text.includes(words), `${locale}: ${words}`);
        }
        assert.ok(!text.includes(t.totalBeforeDelivery));
        assertNoDistance(text, locale, "summary");
        assert.match(html, /href="https:\/\/openrouteservice\.org\/"/);
        assert.match(html, /href="https:\/\/www\.openstreetmap\.org\/copyright"/);
    }
});

test("a zone quote shows the same money rows and no map credit", () => {
    const t = messages("en").CheckoutPage.summary;
    const html = summary("en", { quote: quoteData({ pricingSource: "ZONE", distanceMeters: null, deliveryFee: "20.00" }) });
    const text = getText(html);
    assert.ok(text.includes(t.subtotal) && text.includes("EGP 120"));
    assert.ok(text.includes("EGP 20") && text.includes("EGP 140"));
    assert.ok(!html.includes("openrouteservice") && !html.includes("openstreetmap"));
});

test("without a fee the summary says why, and never adds one", () => {
    for (const locale of ["en", "ar"]) {
        const t = messages(locale).CheckoutPage.summary;
        for (const [delivery, words] of [
            [{ isLoading: true }, t.deliveryLoading],
            [{ needsAddress: true }, t.deliveryNoAddress],
            [{}, t.deliveryPending],
        ]) {
            const text = getText(summary(locale, delivery));
            assert.ok(text.includes(words) && text.includes(t.totalBeforeDelivery), `${locale}: ${words}`);
            // That line is the subtotal already
            assert.ok(!text.includes(t.subtotal), `${locale}: ${words}`);
        }
    }
});

test("a failed quote offers a retry only when asking again can help", () => {
    for (const locale of ["en", "ar"]) {
        const { ErrorPage, CheckoutPage, RestaurantAvailability } = messages(locale);
        // The button, some of the messages say "try again" too
        const hasRetry = (html) => (html.match(/<button[\s\S]*?<\/button>/g) ?? []).some((button) => getText(button) === ErrorPage.retry);
        for (const problem of ["quoteFailed", "ROUTING_TIMEOUT", "ROUTING_UNAVAILABLE", "ROUTING_RATE_LIMITED", "NO_ROUTE", "DELIVERY_PRICING_UNAVAILABLE"]) {
            const html = summary(locale, { error: new PlaceOrderError(problem) });
            assert.ok(getText(html).includes(CheckoutPage.placeError.messages[problem]), `${locale}: ${problem}`);
            const canRetry = !["NO_ROUTE", "DELIVERY_PRICING_UNAVAILABLE"].includes(problem);
            assert.equal(hasRetry(html), canRetry, `${locale}: ${problem}`);
        }
        const recoverable = getText(summary(locale, { error: new PlaceOrderError("quoteFailed"), canRecover: true }));
        assert.ok(recoverable.includes(RestaurantAvailability.recovery));
    }
});

test("a changed fee or address asks for another look, in both languages", () => {
    for (const locale of ["en", "ar"]) {
        const t = messages(locale).CheckoutPage.placeError.messages;
        for (const problem of ["DELIVERY_FEE_CHANGED", "DELIVERY_ADDRESS_CHANGED"]) {
            const html = intl(locale, h(PlaceOrderErrorAlert, { error: new PlaceOrderError(problem), sentItems: [], lines: [] }));
            assert.ok(getText(html).includes(t[problem]), `${locale}: ${problem}`);
        }
    }
});

test("the confirm button waits for a quote, unless an order can be recovered", () => {
    const form = (locale, props) =>
        intl(locale, h(CheckoutForm, {
            userId: "u1", lines, addresses: [home], onSubmit() {}, onAddressChange() {}, isPending: false, isBlocked: false, ...props,
        }));
    const submit = (html) => html.match(/<button[^>]*type="submit".*?<\/button>/)[0];
    const isDisabled = (html) => /\sdisabled=""/.test(submit(html));

    for (const locale of ["en", "ar"]) {
        assert.equal(isDisabled(form(locale)), true);
        assert.equal(isDisabled(form(locale, { canRecover: true })), false);
        const { messages: errors } = messages(locale).CheckoutPage.placeError;
        assert.ok(getText(form(locale, { refusedProblem: "DELIVERY_ADDRESS_CHANGED" })).includes(errors.DELIVERY_ADDRESS_CHANGED));
    }

    client.setQueryData([...getQuoteKey("u1"), home.id, home.version, home.deliveryFee], quoteData());
    const ready = form("en");
    assert.equal(isDisabled(ready), false);
    assert.ok(getText(ready).includes("EGP 63") && getText(ready).includes("EGP 183"));
    assertNoDistance(getText(ready), "en", "form");
});

// ---------- The address screens ----------

const zone = { id: "z", nameAr: "وسط البلد", nameEn: "Downtown", deliveryFee: 20 };
const status = (locale, delivery) => getText(intl(locale, h(DeliveryStatusMessage, { delivery })));

test("a covered address names the area and leaves the fee to checkout", () => {
    assert.equal(status("en", { status: "available", zone }), "We deliver to Downtown. Delivery fees will be calculated at checkout.");
    assert.equal(status("ar", { status: "available", zone }), "بنوصّل لـ وسط البلد. هيتم حساب رسوم التوصيل عند إتمام الطلب.");
    assert.ok(status("en", { status: "available", zone: { ...zone, nameEn: null } }).includes("وسط البلد"));
});

test("the other delivery states keep their messages", () => {
    for (const locale of ["en", "ar"]) {
        const t = messages(locale).AddressPage.delivery;
        for (const state of ["idle", "loading", "outside", "ambiguous", "unconfigured", "error"]) {
            assert.equal(status(locale, { status: state }), t[state], `${locale}: ${state}`);
        }
    }
});
