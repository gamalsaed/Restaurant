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


// ---------- Exceptional states ----------

const { DeliveryFailureReason } = await load("../generated/prisma/enums.ts");
const texts = (locale) => messages(locale).OrderTrackingPage;
// The saved words as they come out on the screen
const reasonLine = (locale, reason) => texts(locale).reason.replace("{reason}", reason);
// Cancelled, rejected and failed orders: four grey numbered rows, nothing ticked or highlighted
function assertOutline(html) {
    const list = html.slice(html.indexOf("<ol"), html.indexOf("</ol>"));
    assert.equal((list.match(/<li[ >]/g) ?? []).length, 4);
    for (const mark of ["aria-current", "bg-error-surface", "bg-success-surface", "lucide-check", "<time"]) {
        assert.equal(list.includes(mark), false, mark);
    }
    assert.deepEqual([...list.matchAll(/aria-hidden="true"[^>]*>(\d)</g)].map(([, number]) => number), ["1", "2", "3", "4"]);
}
const failedAttempt = (driver, attemptNumber, data) => ({ ...attempt(driver, attemptNumber, "FAILED"), ...data });
const event = (action, createdAt, reason = null) => ({
    action, createdAt, reason, actorId: admin.id,
    fromStatus: action === "REJECTED" ? "PENDING" : "IN_PROGRESS", toStatus: action,
});

test("a rejected or cancelled order shows the reason and time the admin's action saved", async () => {
    for (const [name, status, from, reason] of [
        ["reject", "REJECTED", "PENDING", "An item ran out"],
        ["cancel", "CANCELLED", "IN_PROGRESS", "الطلب اتكرر <b>مرتين</b>"],
    ]) {
        const order = await addOrder(customer.id, { status: from });
        const done = await orderAction(name, order.id, { headers: admin.cookie, body: { reason } });
        assert.equal(done.status, 200);
        const saved = await prisma.orderEvent.findFirst({ where: { orderId: order.id, action: status } });

        for (const headers of [customer.cookie, customer.bearer]) {
            const { body } = await readApi(order.id, headers);
            assert.deepEqual(body.data.stateDetails, { state: status, reason, at: saved.createdAt.toISOString() });
            assert.equal(JSON.stringify(body).includes(admin.id), false);
        }
        for (const locale of locales) {
            const html = render(OrderTracking, await getOrder(order), locale);
            // The words stay text, they never become markup
            const shown = reason.replaceAll("<", "&lt;").replaceAll(">", "&gt;");
            assert.ok(html.includes(reasonLine(locale, shown)), `${status} ${locale}`);
            assert.deepEqual(times(html), [saved.createdAt.toISOString()]);
            assert.ok(text(html).includes(texts(locale).times[status].split("{time}")[0]));
            assert.ok(html.includes(texts(locale).states[status].title));
            assert.ok(html.includes('href="/menu"'));
            assert.equal(html.includes(`>${texts(locale).reorder.button}<`), false);
            assertOutline(html);
        }
    }
});

test("only the latest event of the same kind gives the reason, and a long one can wrap", async () => {
    const long = "x".repeat(500);
    for (const status of ["REJECTED", "CANCELLED"]) {
        const order = await addOrder(customer.id, { status, events: { create: [
            event(status, at("30"), long),
            event(status, at("10"), "An older reason"),
            { ...event("ACCEPTED", at("40"), "Another event's words"), toStatus: "IN_PROGRESS" },
        ] } });
        const details = await getOrder(order);
        assert.deepEqual(details.stateDetails, { state: status, reason: long, at: at("30") });
        const json = JSON.stringify(details);
        assert.equal(json.includes("An older reason") || json.includes("Another event"), false);
        assert.match(render(OrderTracking, details), /wrap-anywhere">Reason: <bdi>x{500}<\/bdi>/);
    }
});

test("a missing rejection or cancellation reason is not made up", async () => {
    for (const status of ["REJECTED", "CANCELLED"]) {
        for (const [events, time] of [[[event(status, at("10"))], at("10")], [[], null]]) {
            const details = await getOrder(await addOrder(customer.id, { status, events: { create: events } }));
            assert.deepEqual(details.stateDetails, { state: status, reason: null, at: time });
            for (const locale of locales) {
                const html = render(OrderTracking, details, locale);
                assert.equal(html.includes(reasonLine(locale, "").split("<bdi>")[0]), false);
                assert.deepEqual(times(html), time ? [time] : []);
                assertOutline(html);
            }
        }
    }
});

test("a failed delivery shows each reason in the customer's language, never the note", async () => {
    const driver = await addDriver("Failed Driver");
    for (const failureReason of Object.values(DeliveryFailureReason)) {
        const order = await addOrder(customer.id, {
            status: "FAILED_DELIVERY",
            attempts: { create: [failedAttempt(driver, 1, { failureReason, completedAt: at("40") })] },
        });
        const { body } = await readApi(order.id);
        assert.deepEqual(body.data.stateDetails, { state: "FAILED_DELIVERY", failureReason, at: at("40") });
        for (const secret of ["Private note", "Failed Driver", phone, driver.id, admin.id]) {
            assert.equal(JSON.stringify(body).includes(secret), false, secret);
        }
        for (const locale of locales) {
            const html = render(OrderTracking, body.data, locale);
            const label = texts(locale).failureReasons[failureReason];
            // The apostrophes are escaped in HTML
            assert.ok(html.includes(reasonLine(locale, label.replaceAll("'", "&#x27;"))), `${failureReason} ${locale}`);
            assert.equal(html.includes(failureReason), false);
            assert.equal(html.includes("Private note") || html.includes(texts(locale).closed), false);
            assert.deepEqual(times(html), [at("40")]);
            assertOutline(html);
        }
    }
});

test("a failed delivery without a saved reason or time shows neither", async () => {
    const driver = await addDriver("Failed Driver");
    for (const attempts of [undefined, { create: [failedAttempt(driver, 1)] }]) {
        const details = await getOrder(await addOrder(customer.id, { status: "FAILED_DELIVERY", attempts }));
        assert.deepEqual(details.stateDetails, { state: "FAILED_DELIVERY", failureReason: null, at: null });
        const html = render(OrderTracking, details);
        assert.equal(html.includes("Reason:"), false);
        assert.deepEqual(times(html), []);
        assertOutline(html);
    }
});

test("an order the admin reassigns stays out for delivery, with the new driver and the saved time", async () => {
    const first = await addDriver("First Driver", { phoneNumber: "01011111111" });
    const second = await addDriver("Second Driver", { phoneNumber: "01022222222" });
    const order = await addOrder(customer.id, {
        status: "FAILED_DELIVERY", createdAt: at("00"),
        attempts: { create: [failedAttempt(first, 1, { failureReason: "NO_ANSWER", completedAt: at("40") })] },
    });
    const failed = await prisma.deliveryAttempt.findFirst({ where: { orderId: order.id } });
    const done = await orderAction("reassign", order.id, {
        headers: admin.cookie, body: { driverId: second.id, expectedAttemptId: failed.id },
    });
    assert.equal(done.status, 200);
    const { resolvedAt } = await prisma.deliveryAttempt.findUnique({ where: { id: failed.id } });

    for (const headers of [customer.cookie, customer.bearer]) {
        const { body } = await readApi(order.id, headers);
        assert.equal(body.data.status, "OUT_FOR_DELIVERY");
        assert.deepEqual(body.data.stateDetails, { state: "REASSIGNED", at: resolvedAt.toISOString() });
        assert.deepEqual(body.data.driver, { name: "Second Driver", phone: "01022222222" });
        const json = JSON.stringify(body);
        for (const secret of ["First Driver", "01011111111", first.id, first.email, "NO_ANSWER", "Private note", admin.id]) {
            assert.equal(json.includes(secret), false, secret);
        }
    }
    for (const locale of locales) {
        const html = render(OrderTracking, await getOrder(order), locale);
        assert.ok(html.includes(texts(locale).reassigned));
        assert.ok(html.includes(texts(locale).states.OUT_FOR_DELIVERY.title));
        assert.match(html, /<bdi>Second Driver<\/bdi>/);
        assert.equal((html.match(/aria-current="step"/g) ?? []).length, 1);
        assert.equal(html.includes(texts(locale).outline), false);
        // Sent out again first, under the title. Then the timeline: sent, and on the way at the same moment
        assert.deepEqual(times(html), [resolvedAt.toISOString(), at("00"), resolvedAt.toISOString()]);
        assert.ok(html.includes('href="/account/orders/'));
    }

    // Once it arrives there is nothing left to say about the reassignment
    await prisma.order.update({ where: { id: order.id }, data: { status: "DELIVERED" } });
    assert.equal("stateDetails" in (await getOrder(order)), false);
});

test("with many attempts, each state takes the right one", async () => {
    const driver = await addDriver("Attempt Driver");
    const reassigned = (attemptNumber, minute, failureReason) => failedAttempt(driver, attemptNumber, {
        failureReason, completedAt: at(minute), resolution: "REASSIGNED", resolvedAt: at(String(Number(minute) + 1)),
    });
    const addWith = async (status, attempts) =>
        getOrder(await addOrder(customer.id, { status, attempts: { create: attempts } }));

    // Saved out of order, the attempt number decides
    const out = await addWith("OUT_FOR_DELIVERY", [reassigned(2, "30", "OTHER"), reassigned(1, "10", "OTHER"), attempt(driver, 3)]);
    assert.deepEqual(out.stateDetails, { state: "REASSIGNED", at: at("31") });

    const failedAgain = await addWith("FAILED_DELIVERY", [
        reassigned(1, "10", "PHONE_OFF"), failedAttempt(driver, 2, { failureReason: "WRONG_ADDRESS", completedAt: at("30") }),
    ]);
    assert.deepEqual(failedAgain.stateDetails, { state: "FAILED_DELIVERY", failureReason: "WRONG_ADDRESS", at: at("30") });

    // Like the admin, only the latest attempt closes the case
    const notClosed = await addWith("FAILED_DELIVERY", [
        failedAttempt(driver, 1, { resolution: "CLOSED", resolvedAt: at("11") }), failedAttempt(driver, 2),
    ]);
    assert.equal(notClosed.stateDetails.state, "FAILED_DELIVERY");

    // No saved reassignment time, so only the words
    const untimed = await addWith("OUT_FOR_DELIVERY", [failedAttempt(driver, 1, { resolution: "REASSIGNED" }), attempt(driver, 2)]);
    assert.deepEqual(untimed.stateDetails, { state: "REASSIGNED", at: null });

    const first = await addWith("OUT_FOR_DELIVERY", [attempt(driver, 1)]);
    assert.equal("stateDetails" in first, false);
});

test("a closed failure shows the failure and then the closing, without the closing note", async () => {
    const driver = await addDriver("Closed Driver");
    const order = await addOrder(customer.id, {
        status: "FAILED_DELIVERY",
        attempts: { create: [failedAttempt(driver, 1, { failureReason: "CUSTOMER_ABSENT", completedAt: at("40") })] },
    });
    assert.equal((await getOrder(order)).stateDetails.state, "FAILED_DELIVERY");
    const done = await orderAction("close-failure", order.id, { headers: admin.cookie, body: { reason: "Internal closing words" } });
    assert.equal(done.status, 200);
    const { resolvedAt } = await prisma.deliveryAttempt.findFirst({ where: { orderId: order.id } });
    const closedAt = resolvedAt.toISOString();

    for (const headers of [customer.cookie, customer.bearer]) {
        const { body } = await readApi(order.id, headers);
        assert.equal(body.data.status, "FAILED_DELIVERY");
        assert.deepEqual(body.data.stateDetails, { state: "FAILURE_CLOSED", failureReason: "CUSTOMER_ABSENT", at: at("40"), closedAt });
        for (const secret of ["Internal closing words", "Private note", "Closed Driver", phone, driver.id, admin.id]) {
            assert.equal(JSON.stringify(body).includes(secret), false, secret);
        }
    }
    for (const locale of locales) {
        const html = render(OrderTracking, await getOrder(order), locale);
        assert.ok(html.includes(texts(locale).states.FAILED_DELIVERY.title));
        assert.ok(html.includes(texts(locale).failureReasons.CUSTOMER_ABSENT.replaceAll("'", "&#x27;")));
        assert.ok(html.indexOf(`dateTime="${at("40")}"`) < html.indexOf(texts(locale).closed));
        assert.deepEqual(times(html), [at("40"), closedAt]);
        assert.equal(html.includes("Internal closing words"), false);
        assert.ok(html.includes('href="/menu"'));
        assertOutline(html);
    }
    // The same times in the restaurant's zone, whatever it is
    assert.match(text(render(OrderTracking, await getOrder(order), "en", "Africa/Cairo")), /Delivery failed: January 5 at 3:40\sPM/);
    assert.match(text(render(OrderTracking, await getOrder(order), "en", "UTC")), /Delivery failed: January 5 at 1:40\sPM/);
});

test("the reason and driver details of another customer's order are never read", async () => {
    const driver = await addDriver("Owned Driver");
    for (const data of [
        { status: "REJECTED", events: { create: [event("REJECTED", at("10"), "Owned reason")] } },
        { status: "FAILED_DELIVERY", attempts: { create: [failedAttempt(driver, 1, { failureReason: "OTHER" })] } },
        { status: "OUT_FOR_DELIVERY", attempts: { create: [attempt(driver, 1)] } },
    ]) {
        const order = await addOrder(customer.id, data);
        for (const headers of [other.cookie, other.bearer]) {
            const { status, body } = await readApi(order.id, headers);
            assert.equal(status, 404);
            assert.equal(/Owned|OTHER/.test(JSON.stringify(body)), false);
        }
        assert.equal((await readApi(order.id, {})).status, 401);
        await assert.rejects(getCustomerOrderDetails(other.id, order.id), { code: "not-found" });
    }
});
