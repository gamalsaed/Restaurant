import assert from "node:assert/strict";
import fs from "node:fs";
import { after, before, test } from "node:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server.js";
import { addOrder, orderAction, prisma, run, signUp } from "./helpers.mjs";
import { load, requestHeaders, stop } from "./setup.mjs";

const tracking = "app/[locale]/(customer)/orders/[orderId]/tracking";
const { GET } = await load("app/api/orders/[orderId]/route.ts");
const { getCustomerOrderDetails } = await load("shared/_services/customer-order.service.ts");
const { reorder } = await load(`${tracking}/_actions/reorder.actions.ts`);
const { OrderTracking } = await load(`${tracking}/_components/order-tracking.tsx`);
const { OrderConfirmation } = await load("app/[locale]/(customer)/checkout/confirmation/[orderId]/_components/order-confirmation.tsx");
const { CartContext } = await load("shared/providers/cart-provider.tsx");
const { getReorderItems } = await load("shared/_utils/reorder.utils.ts");
const { priceCheckout } = await load("shared/_utils/checkout-pricing.utils.ts");

const statuses = ["PENDING", "IN_PROGRESS", "OUT_FOR_DELIVERY", "DELIVERED", "FAILED_DELIVERY", "REJECTED", "CANCELLED"];
const locales = ["en", "ar"];
const messages = (locale) => JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)));
const phone = "01055501234";

let customer, other, admin;
before(async () => {
    [customer, other, admin] = [await signUp(), await signUp(), await signUp({ role: "admin" })];
});
after(() => stop(prisma));

async function addDriver(name, data = {}) {
    const user = await signUp({ role: "driver", name, phoneNumber: phone, username: `u${Math.random()}`, ...data });
    await prisma.driverProfile.create({ data: { userId: user.id } });
    return user;
}
const attempt = (driver, attemptNumber, status = "ASSIGNED") => ({
    driverId: driver.id, assignedById: admin.id, attemptNumber, status, failureNote: "Private note",
});
async function readApi(orderId, headers = customer.cookie) {
    const request = new NextRequest(`http://localhost:3000/api/orders/${orderId}`, { headers });
    const response = await requestHeaders.run(request.headers, () => GET(request, { params: Promise.resolve({ orderId }) }));
    return { status: response.status, body: await response.json() };
}
const getOrder = ({ id }) => getCustomerOrderDetails(customer.id, id);

function render(component, order, locale = "en", timeZone = "Africa/Cairo") {
    const client = new QueryClient();
    const cart = { items: [], isLoaded: true, addItem() {} };
    // A missing translation is an error here, not a key on the screen
    const onError = (error) => { throw error; };
    // The app's own zone is another one, so only the zone passed to the screen can give the right time
    const html = renderToStaticMarkup(
        h(NextIntlClientProvider, { locale, messages: messages(locale), timeZone: "Pacific/Auckland", onError },
            h(QueryClientProvider, { client }, h(CartContext, { value: cart }, h(component, { order, timeZone })))),
    );
    client.clear();
    return html;
}
const text = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const times = (html) => [...html.matchAll(/<time dateTime="([^"]+)"/gi)].map(([, time]) => time);

test("the customer sees the name and phone of the driver the admin assigned, and nothing else about them", async () => {
    const driver = await addDriver("Karim Driver");
    const order = await addOrder(customer.id, { status: "IN_PROGRESS" });
    assert.equal("driver" in (await getOrder(order)), false);
    const assigned = await orderAction("assign", order.id, { headers: admin.cookie, body: { driverId: driver.id } });
    assert.equal(assigned.status, 200);

    for (const headers of [customer.cookie, customer.bearer]) {
        const { status, body } = await readApi(order.id, headers);
        assert.equal(status, 200);
        assert.deepEqual(body.data.driver, { name: "Karim Driver", phone });
        const json = JSON.stringify(body);
        const { username } = await prisma.user.findUnique({ where: { id: driver.id } });
        for (const secret of [driver.id, driver.email, username, admin.id, "Private note"]) {
            assert.equal(json.includes(secret), false, secret);
        }
    }
    for (const locale of locales) {
        const html = render(OrderTracking, await getOrder(order), locale);
        assert.match(html, /<bdi>Karim Driver<\/bdi>/);
        assert.ok(html.includes(`<bdi dir="ltr">${phone}</bdi>`));
        // Plain text only, there is no call button
        assert.equal(html.includes("tel:"), false);
    }
});

test("after a reassignment only the current driver is shown", async () => {
    const [first, second] = [await addDriver("First Driver"), await addDriver("Second Driver")];
    const order = await addOrder(customer.id, {
        status: "OUT_FOR_DELIVERY", attempts: { create: [attempt(first, 1, "FAILED"), attempt(second, 2)] },
    });
    const details = await getOrder(order);
    assert.deepEqual(details.driver, { name: "Second Driver", phone });
    assert.equal(JSON.stringify(details).includes("First Driver"), false);
});

test("without an assigned driver the screen still works and shows none", async () => {
    const withdrawn = await addDriver("Withdrawn Driver");
    for (const attempts of [undefined, { create: [attempt(withdrawn, 1, "CANCELLED")] }]) {
        const details = await getOrder(await addOrder(customer.id, { status: "OUT_FOR_DELIVERY", attempts }));
        assert.equal("driver" in details, false);
        assert.equal(text(render(OrderTracking, details)).includes("Your driver"), false);
    }
});

test("the driver is hidden in every other status, even if an assigned attempt is left", async () => {
    for (const status of statuses.filter((status) => status !== "OUT_FOR_DELIVERY")) {
        const driver = await addDriver("Hidden Driver");
        const order = await addOrder(customer.id, { status, attempts: { create: [attempt(driver, 1)] } });
        const json = JSON.stringify(await getOrder(order));
        assert.equal(json.includes("Hidden Driver") || json.includes(phone), false, status);
    }
});

test("another customer can't read the order, its driver or its items", async () => {
    const driver = await addDriver("Karim Driver");
    const order = await addOrder(customer.id, { status: "OUT_FOR_DELIVERY", attempts: { create: [attempt(driver, 1)] } });
    const delivered = await addOrder(customer.id, { status: "DELIVERED" });
    assert.equal((await readApi(order.id, other.cookie)).status, 404);
    assert.equal((await readApi(order.id, {})).status, 401);
    for (const [headers, id] of [[other.cookie, delivered.id], [{}, delivered.id], [admin.cookie, delivered.id],
        [customer.cookie, "missing"], [customer.cookie, "bad!"], [customer.cookie, String(delivered.number)], [customer.cookie, null]]) {
        assert.deepEqual(await run(headers, () => reorder(id)), { error: "failed" });
    }
    const banned = await signUp({ banned: true });
    const own = await addOrder(banned.id, { status: "DELIVERED" });
    assert.deepEqual(await run(banned.cookie, () => reorder(own.id)), { error: "failed" });
});

// The menu as it will be with database ids
const now = Date.parse("2026-12-29T12:00:00Z");
const menu = (changes) => ({
    productId: "p1", slug: "liver", nameAr: "كبدة", nameEn: "Liver", categoryNameAr: "الكبدة", isAvailable: true,
    pricingType: "VARIANT", basePrice: null, priceVerified: true, discountPercent: null, discountStartsAt: null, discountEndsAt: null,
    variants: [{ id: "large", variantId: "v1", nameAr: "كبير", nameEn: "Large", price: 90, priceVerified: true, isAvailable: true }],
    extras: [{ slug: "tahini", productId: "e1", nameAr: "طحينة", nameEn: "Tahini", price: 7, isAvailable: true }],
    ...changes,
});
const saved = (changes) => ({
    productId: "p1", variantId: "v1", productNameAr: "كبدة", productNameEn: "Liver", variantNameAr: "كبير",
    weightGrams: null, quantity: 2, customerNotes: "No onions", unitPrice: 1, lineTotal: 1,
    extras: [{ extraProductId: "e1", quantityPerItem: 1 }], ...changes,
});
const left = { items: [], unavailable: [{ nameAr: "كبدة", nameEn: "Liver" }] };

test("reorder rebuilds the same choices, without any price from the old order", () => {
    const { items, unavailable } = getReorderItems([saved()], [menu()], now);
    assert.deepEqual(unavailable, []);
    assert.deepEqual(items, [{
        productSlug: "liver", variantId: "large", weightGrams: null, customerNotes: "No onions", quantity: 2, extraSlugs: ["tahini"],
    }]);
    // (90 + 7) x 2 today, whatever was paid before
    assert.equal(priceCheckout(items, [menu()], 0, now).total, "194.00");

    const meat = menu({ productId: "p2", slug: "meat", pricingType: "WEIGHT", basePrice: 600, variants: [], extras: [] });
    const kilo = saved({ productId: "p2", variantId: null, variantNameAr: null, weightGrams: 250, extras: [] });
    const both = getReorderItems([kilo, saved({ productId: "gone" })], [menu(), meat], now);
    assert.deepEqual([both.items.map(({ productSlug, weightGrams }) => [productSlug, weightGrams]), both.unavailable.length], [[["meat", 250]], 1]);
});

test("reorder leaves out anything deleted, unavailable or without an id, and never matches by name", () => {
    const [variant] = menu().variants;
    const [extra] = menu().extras;
    const cases = {
        "deleted product": [{ productId: null }],
        "product off the menu": [{ productId: "p9" }],
        "menu without ids": [{ productId: null, variantId: null }, { productId: null, variants: [{ ...variant, variantId: null }] }],
        "deleted variant": [{ variantId: null }],
        "deleted variant, product now has one price": [{ variantId: null }, { pricingType: "FIXED", basePrice: 50, variants: [] }],
        "variant off the menu": [{ variantId: "v9" }],
        "deleted extra": [{ extras: [{ extraProductId: null, quantityPerItem: 1 }] }],
        "deleted extra on a menu without ids": [{ extras: [{ extraProductId: null, quantityPerItem: 1 }] }, { extras: [{ ...extra, productId: null }] }],
        "extra not offered now": [{}, { extras: [] }],
        "two of one extra": [{ extras: [{ extraProductId: "e1", quantityPerItem: 2 }] }],
        "unavailable product": [{}, { isAvailable: false }],
        "category turned off": [{}, { categoryNameAr: null }],
        "unavailable variant": [{}, { variants: [{ ...variant, isAvailable: false }] }],
        "unavailable extra": [{}, { extras: [{ ...extra, isAvailable: false }] }],
        "price not confirmed": [{}, { variants: [{ ...variant, priceVerified: false }] }],
        "weight not sold now": [{ variantId: null, variantNameAr: null, weightGrams: 333 }, { pricingType: "WEIGHT", basePrice: 600, variants: [] }],
    };
    for (const [name, [item, product]] of Object.entries(cases)) {
        assert.deepEqual(getReorderItems([saved(item)], [menu(product)], now), left, name);
    }
});

test("reorder reads a delivered order only, and saves nothing", async () => {
    // Orders placed from the sample menu have no ids
    const create = [{ productNameAr: "كبدة", productNameEn: "Liver", categoryNameAr: "الكبدة", quantity: 1, unitPrice: 50, lineTotal: 50 }];
    const count = () => Promise.all([prisma.order.count(), prisma.orderEvent.count(), prisma.notification.count()]);
    for (const status of statuses) {
        const order = await addOrder(customer.id, { status, items: { create } });
        const counts = await count();
        const result = await run(customer.cookie, () => reorder(order.id));
        assert.deepEqual(result, status === "DELIVERED" ? { error: null, ...left } : { error: "failed" }, status);
        assert.deepEqual(await count(), counts);
    }
});

test("reorder is refused while the made-up menu is on the real site", async () => {
    const order = await addOrder(customer.id, { status: "DELIVERED" });
    const { NODE_ENV } = process.env;
    process.env.NODE_ENV = "production";
    try {
        assert.deepEqual(await run(customer.cookie, () => reorder(order.id)), { error: "unavailable" });
    } finally {
        if (NODE_ENV === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = NODE_ENV;
    }
});

const badgeIcons = {
    PENDING: "clock", IN_PROGRESS: "contrast", OUT_FOR_DELIVERY: "arrow-up-right", DELIVERED: "check",
    FAILED_DELIVERY: "circle-alert", REJECTED: "x", CANCELLED: "minus",
};
const at = (minute) => `2026-01-05T13:${minute}:00.000Z`;
const events = [["CREATED", null, "PENDING", "00"], ["ACCEPTED", "PENDING", "IN_PROGRESS", "05"],
    ["ASSIGNED", "IN_PROGRESS", "OUT_FOR_DELIVERY", "20"], ["DELIVERED", "OUT_FOR_DELIVERY", "DELIVERED", "45"]];

test("all seven statuses show their own words, icon, steps, times and actions in both languages", async () => {
    for (const status of statuses) {
        const index = statuses.indexOf(status);
        const isOnTheWay = index < 4;
        const order = await getOrder(await addOrder(customer.id, {
            status, createdAt: at("00"), deliveredAt: status === "DELIVERED" ? at("45") : null,
            events: { create: events.slice(0, isOnTheWay ? index + 1 : 1).map(([action, fromStatus, toStatus, minute]) => ({
                action, fromStatus, toStatus, createdAt: at(minute),
            })) },
        }));
        for (const locale of locales) {
            const t = messages(locale).OrderTrackingPage;
            const html = render(OrderTracking, order, locale);
            const { title, description } = t.states[status];
            assert.equal(html.split(title).length - 1 >= 2, true, `${status} title and badge`);
            assert.ok(html.includes(description), status);
            assert.match(html, new RegExp(`data-slot="badge"[^]*?lucide-${badgeIcons[status]}[ "]`), status);
            assert.equal((html.match(/<li[ >]/g) ?? []).length, 4);
            assert.equal((html.match(/aria-current="step"/g) ?? []).length, isOnTheWay ? 1 : 0);
            assert.equal(html.includes(t.outline), !isOnTheWay);
            assert.deepEqual(times(html), isOnTheWay ? events.slice(0, index + 1).map(([, , , minute]) => at(minute)) : [], status);
            assert.equal(html.includes(`>${t.reorder.button}<`), status === "DELIVERED");
            assert.equal(html.includes('href="/menu"'), index >= 3);
            assert.ok(html.includes(`href="/account/orders/${order.number}"`));
        }
    }
});

test("a step without a saved event gets no time", async () => {
    const order = await getOrder(await addOrder(customer.id, { status: "DELIVERED", createdAt: at("00") }));
    const html = render(OrderTracking, order);
    assert.deepEqual(times(html), [at("00")]);
    assert.equal(html.includes("Delivered at"), false);
    assert.equal((text(html).match(/Time not recorded/g) ?? []).length, 2);
});

test("times follow the restaurant's timezone and the language, and the saved moment stays the same", async () => {
    const order = await getOrder(await addOrder(customer.id, { status: "PENDING", createdAt: at("00") }));
    for (const component of [OrderTracking, OrderConfirmation]) {
        assert.match(text(render(component, order)), /3:00\sPM/);
        assert.match(text(render(component, order, "en", "UTC")), /1:00\sPM/);
        const month = new Intl.DateTimeFormat("ar", { month: "long", timeZone: "Africa/Cairo" }).format(new Date(at("00")));
        assert.ok(render(component, order, "ar").includes(month));
    }
    assert.deepEqual(times(render(OrderTracking, order, "en", "UTC")), [at("00")]);
});

test("both languages have the same tracking texts", () => {
    const keys = (value, path = "") => typeof value === "string" ? [path] : Object.entries(value).flatMap(([key, child]) => keys(child, `${path}.${key}`));
    const [en, ar] = locales.map((locale) => keys(messages(locale).OrderTrackingPage).sort());
    assert.deepEqual(en, ar);
});

