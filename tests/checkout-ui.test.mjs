import assert from "node:assert/strict";
import fs from "node:fs";
import { after, afterEach, before, beforeEach, test } from "node:test";
import { environmentManager, MutationObserver, onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { addAddress, addZone, placeOrder, prisma, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const page = "app/[locale]/(customer)/checkout";
const { CheckoutForm } = await load(`${page}/_components/checkout-form.tsx`);
const { MissingItemsAlert } = await load(`${page}/_components/missing-items-alert.tsx`);
const { PlaceOrderErrorAlert } = await load(`${page}/_components/place-order-error.tsx`);
const { placeOrderOptions } = await load(`${page}/_hooks/use-place-order.ts`);
const { createCheckoutSchema } = await load(`${page}/_schema/checkout.schema.ts`);
const { getCheckoutItems, getFormValues } = await load(`${page}/_utils/checkout.ts`);
const { buildOrderRequest, getFingerprint, getProblem, getRecoveryPage, PlaceOrderError } = await load(`${page}/_utils/place-order.utils.ts`);
const { addToCart, subtractFromCart } = await load("app/[locale]/(customer)/cart/_utils/cart.utils.ts");
const { CartContext, CartProvider } = await load("shared/providers/cart-provider.tsx");
const { checkoutInputSchema } = await load("shared/_schemas/checkout.schema.ts");
const { CheckoutError } = await load("shared/_utils/service-error.utils.ts");

const realFetch = globalThis.fetch;
const uuid = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/;
let client, requests, answer, storage, placed, userId, customer, values, count = 0;

before(async () => {
    await addZone(0, 10, 20);
    await prisma.restaurantSettings.create({ data: { id: "restaurant", nameAr: "البيضا", isOpen: true, minimumOrderAmount: 0, notifyNewOrders: true } });
});
beforeEach(async () => {
    // Orders can't be deleted, so each test has its own customer
    customer = await signUp({ phoneNumber: `010${String(++count).padStart(8, "0")}`, name: "Nour Ahmed" });
    userId = customer.id;
    values = { ...getFormValues(), addressId: await addAddress(customer), buildingNumber: "12" };
    environmentManager.setIsServer(() => false);
    client = new QueryClient();
    storage = new Map();
    // One storage for every "tab", like a real browser
    globalThis.localStorage = {
        getItem: (key) => storage.get(key) ?? null,
        setItem: (key, value) => void storage.set(key, String(value)),
        removeItem: (key) => void storage.delete(key),
    };
    requests = [];
    placed = [];
    answer = realServer;
    // No test may reach a real server
    globalThis.fetch = async (url, { signal, ...request }) => {
        requests.push({ url, ...request, body: JSON.parse(request.body) });
        signal.throwIfAborted();
        return answer(requests.at(-1));
    };
});
afterEach(() => {
    onlineManager.setOnline(true);
    client.clear();
});
after(() => {
    globalThis.fetch = realFetch;
    delete globalThis.localStorage;
    return stop(prisma);
});

async function realServer({ body }) {
    const { status, data } = await placeOrder({ headers: customer.cookie, body });
    return Response.json(data, { status });
}
// The order is saved, but the customer never hears about it
async function lostAnswer(request) {
    await realServer(request);
    throw new TypeError("Failed to fetch");
}
const refuse = (status, data = {}) => () => Response.json({ error: "private server text", ...data }, { status });

const newItem = (changes) => ({ productSlug: "hawawshi", variantId: "spicy", weightGrams: null, extraSlugs: [], customerNotes: null, quantity: 1, ...changes });
const cartOf = (...items) => items.reduce((cart, item) => addToCart(cart, newItem(item)), []);
const kebab = { productSlug: "lamb-chops-kilo", variantId: null, weightGrams: 250 };
const saveCart = (items, key = "cart") => storage.set(key, JSON.stringify(items));
const readCart = (key = "cart") => JSON.parse(storage.get(key) ?? "[]");
const submission = () => JSON.parse(storage.get(`checkout-submission:${userId}`) ?? "null");

// The real provider. Rendered on its own, it only works on what is saved
function openCart() {
    let cart;
    renderToStaticMarkup(h(CartProvider, null, h(CartContext.Consumer, null, (value) => ((cart = value), null))));
    return cart;
}
const options = (changes) => {
    const { reloadCart, removeItems } = openCart();
    return placeOrderOptions(client, {
        userId, removeItems, getLatestItems: () => getCheckoutItems(reloadCart(), []),
        onPlaced: (order, isCartCleared) => placed.push({ ...order, isCartCleared }), ...changes,
    });
};
const send = (variables, changes) =>
    new MutationObserver(client, options(changes)).mutate({ values, items: getCheckoutItems(readCart(), []), ...variables });
const fails = async (problem, variables, changes) => {
    const error = await send(variables, changes).then(() => assert.fail("placed"), (error) => error);
    assert.equal(getProblem(error), problem);
    return error;
};
const orders = () => prisma.order.count({ where: { customerId: userId } });

const messages = (locale) => JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)));
const intl = (locale, element) =>
    renderToStaticMarkup(h(NextIntlClientProvider, { locale, messages: messages(locale), timeZone: "UTC" }, h(QueryClientProvider, { client }, element)));
const getText = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

test("the request has the real cart and form, and nothing else", async () => {
    const items = cartOf({ extraSlugs: ["extra-tahini", "extra-cheese"], customerNotes: " No onions ", quantity: 2 }, kebab).map((item) => ({
        ...item, price: 1, unitPrice: 1, total: 1, customerId: "someone", status: "DELIVERED",
    }));
    saveCart(items);
    await send({ values: { ...values, floor: " 3 ", landmark: "", deliveryNotes: "Call me", total: 1, deliveryFee: 0, latitude: 5, paymentStatus: "PAID" } });

    const [{ url, method, headers, body, credentials }] = requests;
    assert.deepEqual([url, method, headers, credentials], ["/api/orders", "POST", { "Content-Type": "application/json" }, undefined]);
    assert.match(body.submissionKey, uuid);
    assert.deepEqual(body, {
        submissionKey: body.submissionKey, addressId: values.addressId, buildingNumber: "12", floor: "3", apartment: null, landmark: null, deliveryNotes: "Call me",
        items: [
            { productSlug: "hawawshi", variantId: "spicy", weightGrams: null, extraSlugs: ["extra-cheese", "extra-tahini"], customerNotes: "No onions", quantity: 2 },
            { productSlug: "lamb-chops-kilo", variantId: null, weightGrams: 250, extraSlugs: [], customerNotes: null, quantity: 1 },
        ],
    });
});

test("a placed order clears the cart and the saved key, and shows the server's own numbers", async () => {
    saveCart(cartOf({ quantity: 2 }));
    await send();
    const saved = await prisma.order.findFirst({ where: { customerId: userId } });
    assert.deepEqual([await orders(), readCart(), submission()], [1, [], null]);
    assert.equal(placed.length, 1);
    assert.deepEqual([placed[0].number, placed[0].total, placed[0].replayed, placed[0].isCartCleared], [saved.number, "140.00", false, true]);
    // Leaving the page takes away the observer, not the mutation
    saveCart(cartOf({}));
    const observer = new MutationObserver(client, options());
    const stopWatching = observer.subscribe(() => {});
    const order = observer.mutate({ values, items: readCart() });
    stopWatching();
    await order;
    assert.deepEqual([placed.length, readCart()], [2, []]);
});

test("a fast double click sends one order", async () => {
    saveCart(cartOf({}));
    const first = send();
    // What the hook asks before each click, in the same tick
    assert.equal(client.isMutating({ mutationKey: ["place-order", userId] }), 1);
    await first;
    assert.equal(client.isMutating({ mutationKey: ["place-order", userId] }), 0);
    assert.equal(requests.length, 1);
});

test("two tabs with the same cart make one order, and clear it once", async () => {
    saveCart(cartOf({ quantity: 2 }));
    const items = readCart();
    const release = Promise.withResolvers();
    answer = async (request) => (await release.promise, realServer(request));
    const both = [send(), send()];
    while (requests.length < 2) await new Promise((resolve) => setTimeout(resolve, 5));
    assert.equal(requests[0].body.submissionKey, requests[1].body.submissionKey);
    // Ordered again in a third tab before the answers
    saveCart(items.map((item) => ({ ...item, quantity: 5 })));
    release.resolve();
    await Promise.all(both);
    assert.equal(await orders(), 1);
    assert.deepEqual(readCart().map(({ quantity }) => quantity), [3]);
});

test("the key stays the same until there is a clear answer", async () => {
    saveCart(cartOf({}));
    for (const [problem, reply] of [
        ["noAnswer", () => { throw new TypeError("Failed to fetch"); }],
        ["noAnswer", () => { throw new DOMException("Too long", "TimeoutError"); }],
        ["noAnswer", () => new Response("<html>", { status: 200 })],
        ["noAnswer", () => new Response('{"success":true,"da', { status: 201 })],
        ["noAnswer", () => Response.json({ success: true, data: { number: 5 } }, { status: 201 })],
        ["failed", refuse(500)], ["failed", refuse(502)], ["failed", refuse(404)], ["failed", refuse(422, { code: "NEW_CODE" })],
        ["ORDER_NOT_SAVED", refuse(409, { code: "ORDER_NOT_SAVED" })],
        // These are checked before the server looks for the order, so they don't prove the first try failed
        ["signedOut", refuse(401)], ["notAllowed", refuse(403)], ["invalid", refuse(400)],
    ]) {
        answer = reply;
        await fails(problem);
        assert.equal(submission().submissionKey, requests[0].body.submissionKey, problem);
    }
    assert.equal(new Set(requests.map(({ body }) => body.submissionKey)).size, 1);
    assert.deepEqual([readCart().length, placed.length], [1, 0]);
});

test("a clear refusal ends the key and keeps the cart", async () => {
    saveCart(cartOf({}));
    for (const [problem, reply] of [
        ["signedOut", refuse(401)], ["notAllowed", refuse(403)], ["invalid", refuse(400)], ["invalid", refuse(415)],
        ["not-found", refuse(404, { code: "not-found" })], ["outside", refuse(422, { code: "outside" })], ["RESTAURANT_CLOSED", refuse(422, { code: "RESTAURANT_CLOSED" })],
    ]) {
        answer = reply;
        await fails(problem);
        assert.equal(submission(), null, problem);
    }
    assert.equal(new Set(requests.map(({ body }) => body.submissionKey)).size, 7);
    assert.equal(readCart().length, 1);

    // The server looks for a saved order first, so after a retry this is clear too
    answer = refuse(500);
    await fails("failed");
    answer = refuse(422, { code: "RESTAURANT_CLOSED" });
    await fails("RESTAURANT_CLOSED");
    assert.equal(submission(), null);
});

test("after a lost answer and a refresh, the same cart gets the same order", async () => {
    saveCart(cartOf({ quantity: 2 }, kebab));
    answer = lostAnswer;
    await fails("noAnswer");
    assert.deepEqual([await orders(), readCart().length, placed.length], [1, 2, 0]);

    // Nothing is left in memory. The order moved on in the meantime
    client = new QueryClient();
    await prisma.order.updateMany({ where: { customerId: userId }, data: { status: "IN_PROGRESS" } });
    // Another place in the cart is still the same order
    saveCart(readCart().reverse());
    answer = realServer;
    await send();
    assert.equal(await orders(), 1);
    assert.deepEqual([placed[0].replayed, placed[0].status, placed[0].isCartCleared], [true, "IN_PROGRESS", true]);
    assert.deepEqual([readCart(), submission()], [[], null]);
});

test("a changed order asks first when the last one has no answer, and gets its own key", async () => {
    saveCart(cartOf({}));
    answer = lostAnswer;
    await fails("noAnswer");
    const first = submission();
    const changed = { values: { ...values, floor: "4" } };
    await fails("unconfirmed", changed);
    saveCart(cartOf({}, kebab));
    await fails("unconfirmed");
    // Nothing was sent, and the first key is still there
    assert.equal(requests.length, 1);
    assert.deepEqual(submission(), first);

    answer = realServer;
    await send({ isConfirmed: true });
    assert.notEqual(requests[1].body.submissionKey, first.submissionKey);
    assert.equal(await orders(), 2);
    assert.deepEqual(readCart(), []);
});

test("the same cart much later asks first, because it may be a new order", async () => {
    saveCart(cartOf({}));
    answer = lostAnswer;
    await fails("noAnswer");
    storage.set(`checkout-submission:${userId}`, JSON.stringify({ ...submission(), sentAt: Date.now() - 2 * 60 * 60 * 1000 }));
    await fails("unconfirmed");
    answer = realServer;
    await send({ isConfirmed: true });
    assert.equal(await orders(), 2);
});

test("every change makes a different fingerprint, and the saved one has nothing private", async () => {
    const [item] = cartOf({});
    const print = (changes, cart = [item]) => getFingerprint(buildOrderRequest({ ...values, ...changes }, cart));
    const base = await print();
    assert.match(base, /^[\da-f]{64}$/);
    assert.equal(await print({ floor: "  " }), base);
    const others = await Promise.all([
        ...["addressId", "buildingNumber", "floor", "apartment", "landmark", "deliveryNotes"].map((name) => print({ [name]: "9" })),
        ...[{ quantity: 2 }, { variantId: "regular" }, { weightGrams: 250 }, { extraSlugs: ["extra-tahini"] }, { customerNotes: "x" }, { productSlug: "burger" }].map((change) => print({}, [{ ...item, ...change }])),
    ]);
    assert.equal(new Set([base, ...others]).size, others.length + 1);

    saveCart(cartOf({ customerNotes: "secret note" }));
    answer = refuse(500);
    await fails("failed", { values: { ...values, landmark: "secret place" } });
    assert.deepEqual(Object.keys(submission()).sort(), ["fingerprint", "sentAt", "submissionKey"]);
    assert.ok(!JSON.stringify(submission()).includes("secret"));
    // Someone else on this browser has their own
    await fails("failed", {}, { userId: "someone-else" });
    assert.notEqual(requests[0].body.submissionKey, requests[1].body.submissionKey);
});

test("nothing is sent for a guest, a cart that changed elsewhere, or without a place to save the key", async () => {
    saveCart(cartOf({}));
    await fails("signedOut", {}, { userId: undefined });
    const items = readCart();
    saveCart(cartOf({ quantity: 3 }));
    await fails("cartChanged", { items });
    localStorage.setItem = () => { throw new DOMException("Full", "QuotaExceededError"); };
    await fails("failed");
    assert.equal(requests.length, 0);
});

test("offline fails right away and is never sent later", async () => {
    saveCart(cartOf({}));
    onlineManager.setOnline(false);
    answer = () => { throw new TypeError("Failed to fetch"); };
    await fails("noAnswer");
    onlineManager.setOnline(true);
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(requests.length, 1);
});

test("what another tab added while the order was sent stays in the cart", async () => {
    const cases = [
        // New items and extra pieces
        [[{ quantity: 2 }], cartOf({ quantity: 3 }, kebab), [["hawawshi", 1], ["lamb-chops-kilo", 1]], true],
        // Fewer pieces than ordered, or already removed
        [[{ quantity: 2 }], cartOf({ quantity: 1 }), [], true],
        [[{ quantity: 2 }], [], [], true],
        // The ordered one is gone and there is another. It could be an edited copy, so it stays and the customer is told
        [[{ quantity: 2 }], cartOf({ variantId: "regular", quantity: 2 }), [["hawawshi", 2]], false],
    ];
    for (const [ordered, now, left, isCartCleared] of cases) {
        saveCart(cartOf(...ordered));
        answer = async (request) => (saveCart(now), realServer(request));
        await send();
        assert.deepEqual(readCart().map(({ productSlug, quantity }) => [productSlug, quantity]), left);
        assert.equal(placed.at(-1).isCartCleared, isCartCleared);
        assert.equal(submission(), null);
    }
    const [item] = cartOf({ quantity: 2 });
    assert.deepEqual(subtractFromCart([item], []), [item]);
});

test("ordered items don't come back from the guest cart", async () => {
    saveCart(cartOf({}));
    saveCart(cartOf({}, kebab), "unSignedUserCart");
    await send();
    assert.deepEqual([readCart(), readCart("unSignedUserCart").map(({ productSlug }) => productSlug)], [[], ["lamb-chops-kilo"]]);
    // Now checkout shows the guest cart, and it can be ordered too
    await send();
    assert.deepEqual([getCheckoutItems(readCart(), []), placed.at(-1).isCartCleared, await orders()], [[], true, 2]);
});

test("when the cart can't be cleared the order is still placed, and can't be placed twice", async () => {
    saveCart(cartOf({}));
    const removeItems = () => { throw new Error("Storage is broken"); };
    await send({}, { removeItems });
    assert.deepEqual([placed.length, placed[0].isCartCleared, readCart().length, requests.length], [1, false, 1, 1]);
    await send();
    assert.deepEqual([await orders(), placed[1].replayed, placed[1].isCartCleared, readCart()], [1, true, true, []]);
});

test("the real server's refusals are understood, and point at the right item", async () => {
    saveCart([...cartOf({}), ...cartOf({ productSlug: "gone" })]);
    const error = await fails("PRODUCT_NOT_FOUND");
    assert.equal(error.details.itemIndex, 1);
    await prisma.restaurantSettings.update({ where: { id: "restaurant" }, data: { minimumOrderAmount: 500 } });
    saveCart(cartOf({}));
    const minimum = await fails("MINIMUM_ORDER_NOT_REACHED");
    assert.equal(Number(minimum.details.minimumOrderAmount), 500);
    await prisma.restaurantSettings.update({ where: { id: "restaurant" }, data: { minimumOrderAmount: 0 } });
    await fails("not-found", { values: { ...values, addressId: "missing" } });
    await fails("invalid", { values: { ...values, buildingNumber: "a".repeat(201) } });
    assert.deepEqual([await orders(), readCart().length, submission()], [0, 1, null]);
});

test("every problem has its own message in both languages, and never the server's text", () => {
    const [item] = cartOf({});
    const lines = [{ id: item.id, name: "Hawawshi", quantity: 1, total: 60 }];
    const show = (locale, error, sentItems = [item]) => intl(locale, h(PlaceOrderErrorAlert, { error, sentItems, lines }));
    const codes = Object.keys(messages("en").CheckoutPage.placeError.messages);
    // The compiler checks that each code has a message, this checks that no code is left out of the list
    for (const code of ["RESTAURANT_CLOSED", "CATALOG_NOT_READY", "INVALID_EXTRA"]) assert.ok(codes.includes(code) && new CheckoutError(code).message);
    for (const locale of ["en", "ar"]) {
        const texts = codes.map((code) => getText(show(locale, new PlaceOrderError(code, { itemIndex: 0, minimumOrderAmount: "150.00" }))));
        assert.equal(new Set(texts).size, codes.length);
        for (const [index, text] of texts.entries()) {
            assert.ok(text && !/[{}]|CheckoutPage|private/.test(text), text);
            const isAboutItem = /^(PRODUCT|VARIANT|INVALID)_/.test(codes[index]) && codes[index] !== "INVALID_CHECKOUT_TOTAL";
            assert.equal(text.includes("Hawawshi"), isAboutItem, text);
        }
    }
    assert.match(getText(show("en", new PlaceOrderError("MINIMUM_ORDER_NOT_REACHED", { minimumOrderAmount: "150.00" }))), /EGP 150 /);
    assert.match(show("en", new PlaceOrderError("signedOut")), /href="\/sign-in"/);
    assert.match(show("en", new PlaceOrderError("INVALID_WEIGHT")), /one of the items.*href="\/cart"/);
    assert.ok(!show("en", new Error("private database text")).includes("private"));
    for (const [problem, href] of [["outside", "/add-new-address"], ["CUSTOMER_INFO_INCOMPLETE", "/account/profile"], ["RESTAURANT_CLOSED", null], ["noAnswer", null]]) {
        assert.equal(getRecoveryPage(problem), href);
    }
});

test("while sending, the form is locked and says so. With missing items it can't be sent", () => {
    const address = { id: "a1", label: "Home", formattedAddress: "12 Test Street", buildingNumber: "12", deliveryFee: 20 };
    const show = (locale, props) =>
        intl(locale, h(CheckoutForm, { lines: [], addresses: [address], onSubmit() {}, onAddressChange() {}, isPending: false, isBlocked: false, ...props }));
    const submit = (html) => html.match(/<button[^>]*type="submit".*?<\/button>/)[0];
    for (const locale of ["en", "ar"]) {
        const { confirm, sending } = messages(locale).CheckoutPage;
        const [idle, pending] = [show(locale), show(locale, { isPending: true })];
        assert.ok(getText(submit(idle)).includes(confirm) && !/\sdisabled=""/.test(submit(idle)) && !/readonly/i.test(idle));
        assert.ok(getText(submit(pending)).includes(sending) && /\sdisabled=""/.test(submit(pending)));
        assert.equal(pending.match(/readonly=""/gi).length, 5);
        assert.match(pending, /role="radio"[^>]*aria-disabled="true"|aria-disabled="true"[^>]*role="radio"/);
        assert.match(submit(show(locale, { isBlocked: true })), /\sdisabled=""/);
        for (const count of [1, 2, 3, 11]) assert.ok(!/[{}#]/.test(getText(intl(locale, h(MissingItemsAlert, { count, onRemove() {} })))));
    }
});

test("the form has the same limits as the server", () => {
    const schema = createCheckoutSchema((key) => key);
    const input = (changes) => ({ ...values, ...changes });
    for (const [name, max] of [["buildingNumber", 200], ["floor", 200], ["apartment", 200], ["landmark", 200], ["deliveryNotes", 300]]) {
        for (const [length, isValid] of [[max, true], [max + 1, false]]) {
            const form = schema.safeParse(input({ [name]: "a".repeat(length) }));
            const request = buildOrderRequest(input({ [name]: "a".repeat(length) }), cartOf({}));
            assert.deepEqual([form.success, checkoutInputSchema.safeParse(request).success], [isValid, isValid], name);
            if (!isValid) assert.equal(form.error.issues[0].message, "tooLong");
        }
    }
});
