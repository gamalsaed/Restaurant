import assert from "node:assert/strict";
import fs from "node:fs";
import { after, afterEach, before, beforeEach, test } from "node:test";
import { environmentManager, MutationObserver, onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { addAddress, addZone, placeOrder, prisma, signUp } from "./helpers.mjs";
import { seedMenu } from "./fixtures.mjs";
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
let client, requests, answer, storage, placed, userId, customer, values, menu, count = 0;

// Node 22 has no Web Locks. Same rules as the browser: in order, one exclusive or many shared
function createLocks() {
    const locks = new Map();
    const canHold = ({ held }, mode) => held.length === 0 || (mode === "shared" && held.every((other) => other === "shared"));
    function next(lock) {
        while (lock.queue.length > 0 && canHold(lock, lock.queue[0].mode)) {
            const { mode, start } = lock.queue.shift();
            lock.held.push(mode);
            start();
        }
    }
    return {
        async request(name, { mode = "exclusive", ifAvailable = false, signal }, work) {
            if (!locks.has(name)) locks.set(name, { held: [], queue: [] });
            const lock = locks.get(name);
            if (ifAvailable && (lock.queue.length > 0 || !canHold(lock, mode))) return work(null);
            await new Promise((start, reject) => {
                const waiting = { mode, start };
                signal?.addEventListener("abort", () => {
                    if (!lock.queue.includes(waiting)) return;
                    lock.queue.splice(lock.queue.indexOf(waiting), 1);
                    reject(signal.reason);
                });
                lock.queue.push(waiting);
                next(lock);
            });
            try {
                return await work({ name, mode });
            } finally {
                lock.held.splice(lock.held.indexOf(mode), 1);
                next(lock);
            }
        },
    };
}
const setLocks = (value) => Object.defineProperty(navigator, "locks", { value, configurable: true });

before(async () => {
    menu = await seedMenu();
    await addZone(0, 10, 20);
    await signUp({ phoneNumber: "01199999999", role: "admin" });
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
    setLocks(createLocks());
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
    delete navigator.locks;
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

const newItem = (changes) => ({ productSlug: "hawawshi", variantId: menu.hawawshi.spicy, weightGrams: null, extraSlugs: [], customerNotes: null, quantity: 1, ...changes });
const cartOf = (...items) => items.reduce((cart, item) => addToCart(cart, newItem(item)), []);
const kebab = { productSlug: "lamb-chops-kilo", variantId: null, weightGrams: 250 };
const liver = () => ({ productSlug: "kebda", variantId: menu.kebda.fino });
const saveCart = (items, key = "cart") => storage.set(key, JSON.stringify(items));
const readCart = (key = "cart") => JSON.parse(storage.get(key) ?? "[]");
const submissions = () => JSON.parse(storage.get(`checkout-submission:${userId}`) ?? "[]");
const submission = () => submissions()[0] ?? null;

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
// One order, one event, and one notification for the only admin
async function savedOnce() {
    const events = await prisma.orderEvent.findMany({ where: { order: { customerId: userId } }, include: { notifications: true } });
    assert.deepEqual([await orders(), events.map(({ action, notifications }) => [action, notifications.length])], [1, [["CREATED", 1]]]);
}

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
            { productSlug: "hawawshi", variantId: menu.hawawshi.spicy, weightGrams: null, extraSlugs: ["extra-cheese", "extra-tahini"], customerNotes: "No onions", quantity: 2 },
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
        ...[{ quantity: 2 }, { variantId: menu.hawawshi.regular }, { weightGrams: 250 }, { extraSlugs: ["extra-tahini"] }, { customerNotes: "x" }, { productSlug: "burger" }].map((change) => print({}, [{ ...item, ...change }])),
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
        [[{ quantity: 2 }], cartOf({ variantId: menu.hawawshi.regular, quantity: 2 }), [["hawawshi", 2]], false],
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
    for (const code of ["RESTAURANT_CLOSED", "PRODUCT_UNAVAILABLE", "INVALID_EXTRA"]) assert.ok(codes.includes(code) && new CheckoutError(code).message);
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

const addCoupon = (code, data) =>
    prisma.coupon.create({ data: { code, type: "PERCENT", value: 10, startsOn: new Date("2000-01-01"), endsOn: new Date("2999-12-31"), ...data } });

test("a new food price stops the order, loads the menu again and ends the key", async () => {
    saveCart(cartOf({}));
    let reloads = 0;
    const seen = { expectedSubtotal: "60.00" };
    await prisma.productVariant.update({ where: { id: menu.hawawshi.spicy }, data: { price: 70 } });
    try {
        await fails("ORDER_PRICE_CHANGED", seen, { reloadPrices: () => reloads++ });
        assert.deepEqual([await orders(), readCart().length, submission(), reloads], [0, 1, null, 1]);
        await send({ expectedSubtotal: "70.00" });
        assert.deepEqual([await orders(), placed[0].total], [1, "90.00"]);
    } finally {
        await prisma.productVariant.update({ where: { id: menu.hawawshi.spicy }, data: { price: 60 } });
    }
});

test("prices that change but add up to the same stop the order too", async () => {
    const { regular, spicy } = menu.hawawshi;
    const setPrices = (first, second) =>
        prisma.$transaction([[spicy, first], [regular, second]].map(([id, price]) => prisma.productVariant.update({ where: { id }, data: { price } })));
    saveCart(cartOf({}, { variantId: regular }));
    let reloads = 0;
    await setPrices(70, 50);
    try {
        const seen = { expectedSubtotal: "120.00", expectedLineTotals: ["60.00", "60.00"] };
        await fails("ORDER_PRICE_CHANGED", seen, { reloadPrices: () => reloads++ });
        assert.deepEqual([await orders(), readCart().length, submission(), reloads], [0, 2, null, 1]);

        // What was seen isn't part of the order: after a lost answer the same order is found with other prices
        answer = lostAnswer;
        await fails("noAnswer", { ...seen, expectedLineTotals: ["70.00", "50.00"] });
        answer = realServer;
        await send(seen);
        assert.deepEqual(requests.map(({ body }) => body.expectedLineTotals), [["60.00", "60.00"], ["70.00", "50.00"], ["60.00", "60.00"]]);
        await savedOnce();
        assert.deepEqual([placed[0].replayed, placed[0].total], [true, "140.00"]);
    } finally {
        await setPrices(60, 60);
    }
});

test("a coupon goes with the order, and a changed discount has to be seen first", async () => {
    await addCoupon("CHECKOUT10");
    saveCart(cartOf({}));
    const seen = { expectedSubtotal: "60.00", couponCode: "CHECKOUT10" };
    await fails("COUPON_DISCOUNT_CHANGED", { ...seen, expectedDiscount: "9.00" });
    assert.deepEqual([await orders(), submission()], [0, null]);
    await send({ ...seen, expectedDiscount: "6.00" });
    assert.deepEqual([placed[0].couponCode, placed[0].discount, placed[0].total], ["CHECKOUT10", "6.00", "74.00"]);
});

test("a lost answer with a coupon is found again, even after the coupon was turned off", async () => {
    const coupon = await addCoupon("LOST10");
    saveCart(cartOf({}));
    const seen = { expectedSubtotal: "60.00", couponCode: "LOST10", expectedDiscount: "6.00" };
    answer = lostAnswer;
    await fails("noAnswer", seen);
    await prisma.coupon.update({ where: { id: coupon.id }, data: { isActive: false } });
    answer = realServer;
    // The discount isn't known any more, but the code is still the same order
    await send({ couponCode: "LOST10", blockedBy: "noCoupon" });
    await savedOnce();
    assert.deepEqual([placed[0].replayed, placed[0].discount], [true, "6.00"]);
});

test("another coupon is another order, and no coupon keeps the old fingerprint", async () => {
    const request = buildOrderRequest(values, cartOf({}));
    const plain = await getFingerprint(request);
    assert.equal(await getFingerprint({ ...request, couponCode: undefined }), plain);
    const [first, second] = await Promise.all(["AAA", "BBB"].map((couponCode) => getFingerprint({ ...request, couponCode })));
    assert.equal(new Set([plain, first, second]).size, 3);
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

test("missing settings and a closed restaurant are told apart, and nothing is ordered until it opens", async () => {
    const example = cartOf(liver());
    saveCart(example);
    await prisma.restaurantSettings.delete({ where: { id: "restaurant" } });
    await fails("RESTAURANT_NOT_CONFIGURED");
    assert.deepEqual([await orders(), readCart()], [0, example]);
    await prisma.restaurantSettings.create({ data: { id: "restaurant", nameAr: "البيضا", isOpen: false, minimumOrderAmount: 0, notifyNewOrders: true } });
    await fails("RESTAURANT_CLOSED");
    assert.deepEqual([await orders(), readCart()], [0, example]);
    await prisma.restaurantSettings.update({ where: { id: "restaurant" }, data: { isOpen: true } });
    await send();
    assert.deepEqual([await orders(), placed[0].total, readCart()], [1, "75.00", []]);
});

test("a delayed tab can't order again after the first one succeeded", async () => {
    saveCart(cartOf(liver()));
    const digest = crypto.subtle.digest.bind(crypto.subtle);
    const [started, resume] = [Promise.withResolvers(), Promise.withResolvers()];
    let hold = true;
    crypto.subtle.digest = async (...args) => {
        const result = await digest(...args);
        if (hold) {
            hold = false;
            started.resolve();
            await resume.promise;
        }
        return result;
    };
    try {
        const delayed = send().catch(getProblem);
        await started.promise;
        await send();
        assert.deepEqual([await orders(), readCart()], [1, []]);
        resume.resolve();
        const outcome = await delayed;
        await savedOnce();
        assert.equal(outcome, "cartChanged");
    } finally {
        resume.resolve();
        crypto.subtle.digest = digest;
    }
});

test("a lost order keeps its key when the changed one is refused", async () => {
    saveCart(cartOf(liver()));
    answer = lostAnswer;
    await fails("noAnswer");
    assert.equal(await orders(), 1);
    await prisma.restaurantSettings.update({ where: { id: "restaurant" }, data: { isOpen: false } });
    answer = realServer;
    const changed = { values: { ...values, buildingNumber: "14" } };
    await fails("unconfirmed", changed);
    await fails("RESTAURANT_CLOSED", { ...changed, isConfirmed: true });
    await prisma.restaurantSettings.update({ where: { id: "restaurant" }, data: { isOpen: true } });
    // Nothing is left in memory after a refresh
    client = new QueryClient();
    await send();
    await savedOnce();
    assert.equal(requests.at(-1).body.submissionKey, requests[0].body.submissionKey);
    assert.equal(placed.at(-1).replayed, true);
    assert.deepEqual([readCart(), submission()], [[], null]);
});

test("two tabs at the same moment make one order, even when one sees the other's changes late", async () => {
    // Real tabs can get the lock before they see what the last one saved
    const { getItem } = localStorage;
    const late = new Map();
    localStorage.getItem = (key) => (late.has(key) ? late.get(key) : getItem(key));
    for (const name of ["setItem", "removeItem"]) {
        const write = localStorage[name];
        localStorage[name] = (key, value) => {
            if (!late.has(key)) late.set(key, getItem(key));
            write(key, value);
            setTimeout(() => late.delete(key), 20);
        };
    }
    saveCart(cartOf({ quantity: 2 }));
    const results = await Promise.all([send(), send()].map((sent) => sent.catch(getProblem)));
    assert.ok(results.every((result) => result === "cartChanged" || result.order.number === placed[0].number));
    await savedOnce();
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.deepEqual([readCart(), submissions()], [[], []]);
});

test("without Web Locks nothing is sent, and the customer is told", async () => {
    saveCart(cartOf({}));
    delete navigator.locks;
    if (navigator.locks) return;
    await fails("unsupported");
    assert.deepEqual([requests.length, readCart().length, submissions()], [0, 1, []]);
});

test("a tab that waits too long for its turn sends nothing", async (t) => {
    saveCart(cartOf({}));
    t.mock.method(AbortSignal, "timeout", () => AbortSignal.abort());
    setLocks({ request: async (name, { signal }, work) => (signal?.throwIfAborted(), work({})) });
    await fails("failed");
    assert.deepEqual([requests.length, submissions()], [0, []]);
});

test("an answer ends only its own order, the others can still be tried again", async () => {
    saveCart(cartOf({}));
    answer = lostAnswer;
    await fails("noAnswer");
    const [first] = submissions();
    answer = realServer;
    const changed = { values: { ...values, floor: "4" }, items: readCart() };
    await fails("unconfirmed", changed);
    await send({ ...changed, isConfirmed: true });
    assert.deepEqual([await orders(), submissions()], [2, [first]]);

    // A third one is different from both, so it asks again
    saveCart(cartOf({}));
    await fails("unconfirmed", { values: { ...values, floor: "5" } });
    await send();
    assert.deepEqual([await orders(), placed.at(-1).replayed, submissions()], [2, true, []]);
    // Everything is answered now, so the same cart is a new order
    saveCart(cartOf({}));
    await send();
    assert.deepEqual([await orders(), placed.at(-1).replayed], [3, false]);
});

test("a refusal in one tab keeps the key while another tab still sends it", async () => {
    saveCart(cartOf({}));
    const release = Promise.withResolvers();
    answer = async (request) => {
        if (requests.length === 1) {
            while (requests.length < 2) await new Promise((resolve) => setTimeout(resolve, 5));
            return refuse(422, { code: "RESTAURANT_CLOSED" })();
        }
        await release.promise;
        return lostAnswer(request);
    };
    const refused = fails("RESTAURANT_CLOSED");
    const lost = fails("noAnswer");
    await refused;
    assert.equal(submissions().length, 1);
    release.resolve();
    await lost;
    answer = realServer;
    await send();
    await savedOnce();
    assert.deepEqual([placed.at(-1).replayed, readCart(), submissions()], [true, [], []]);
});

test("orders without an answer are never dropped to make room, unless they are old", async () => {
    saveCart(cartOf({}));
    answer = () => { throw new TypeError("Failed to fetch"); };
    const floor = (value) => ({ values: { ...values, floor: String(value) }, isConfirmed: true });
    for (let i = 1; i <= 5; i++) await fails("noAnswer", floor(i));
    const all = submissions();
    assert.equal(all.length, 5);
    await fails("tooManyUnconfirmed", floor(6));
    assert.deepEqual([requests.length, submissions()], [5, all]);
    // Each of them still has its own key
    for (let i = 1; i <= 5; i++) {
        await fails("noAnswer", { ...floor(i), isConfirmed: false });
        assert.equal(requests.at(-1).body.submissionKey, requests[i - 1].body.submissionKey);
    }

    const old = { ...all[0], sentAt: Date.now() - 2 * 60 * 60 * 1000 };
    storage.set(`checkout-submission:${userId}`, JSON.stringify([old, ...all.slice(1)]));
    await fails("noAnswer", floor(6));
    assert.deepEqual(submissions().slice(0, 4), all.slice(1));
    assert.equal(submissions().length, 5);
});

test("a key saved by the version before this one still finds its order", async () => {
    saveCart(cartOf({}));
    answer = lostAnswer;
    await fails("noAnswer");
    storage.set(`checkout-submission:${userId}`, JSON.stringify(submission()));
    answer = realServer;
    await send();
    await savedOnce();
    assert.deepEqual([placed[0].replayed, submissions()], [true, []]);
});

test("an old order without an answer stops asking once the customer ordered anyway", async () => {
    saveCart(cartOf({}));
    answer = lostAnswer;
    await fails("noAnswer");
    storage.set(`checkout-submission:${userId}`, JSON.stringify([{ ...submission(), sentAt: Date.now() - 2 * 60 * 60 * 1000 }]));
    const changed = { values: { ...values, floor: "4" } };
    // A refusal doesn't end the old one, so its warning stays
    answer = refuse(422, { code: "RESTAURANT_CLOSED" });
    await fails("unconfirmed", changed);
    await fails("RESTAURANT_CLOSED", { ...changed, isConfirmed: true });
    await fails("unconfirmed");
    answer = realServer;
    await send({ ...changed, isConfirmed: true });
    assert.deepEqual(submissions(), []);
});

for (const slowRequest of ["first", "second"]) {
    test(`late 422 from the ${slowRequest} tab cannot erase another tab's lost success`, async () => {
        saveCart(cartOf(liver()));
        const setOpen = (isOpen) => prisma.restaurantSettings.update({ where: { id: "restaurant" }, data: { isOpen } });
        await setOpen(false);
        const refused = Promise.withResolvers();
        const release = Promise.withResolvers();
        const started = Promise.withResolvers();
        answer = async (request) => {
            const first = requests.length === 1;
            started.resolve();
            if (first === (slowRequest === "first")) {
                const response = await realServer(request);
                refused.resolve(response.status);
                await release.promise;
                return response;
            }
            await refused.promise;
            await setOpen(true);
            return lostAnswer(request);
        };

        const first = send().catch(getProblem);
        await started.promise;
        const second = send().catch(getProblem);
        const [late, lost] = slowRequest === "first" ? [first, second] : [second, first];
        try {
            assert.equal(await refused.promise, 422);
            assert.equal(await lost, "noAnswer");
            await savedOnce();
        } finally {
            release.resolve();
        }
        assert.equal(await late, "RESTAURANT_CLOSED");
        assert.equal(readCart().length, 1);
        client.clear();
        client = new QueryClient();
        answer = realServer;
        await send();
        await savedOnce();
        assert.equal(new Set(requests.map(({ body }) => body.submissionKey)).size, 1);
        assert.equal(placed.at(-1).replayed, true);
        assert.deepEqual([readCart(), submissions()], [[], []]);
    });
}
