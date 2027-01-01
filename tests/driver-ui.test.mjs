// The driver pages as they are first drawn, with the data already loaded. No browser, so no taps
import assert from "node:assert/strict";
import fs from "node:fs";
import { after, afterEach, beforeEach, test } from "node:test";
import { environmentManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, stop } from "./setup.mjs";

const area = "app/[locale]/(driver)";
const { driverKeys: keys } = await load(`${area}/_hooks/use-driver-queries.ts`);
const { DriverNav } = await load(`${area}/_components/driver-nav.tsx`);
const { DriverHome } = await load(`${area}/driver/_components/driver-home.tsx`);
const { DriverOrder } = await load(`${area}/driver/orders/[attemptId]/_components/driver-order.tsx`);
const { DeliveryHistory } = await load(`${area}/driver/history/_components/delivery-history.tsx`);
const { AccountMenu } = await load(`${area}/driver/account/_components/account-menu.tsx`);
const { AvailabilityForm } = await load(`${area}/driver/account/availability/_components/availability-form.tsx`);
const { NotificationItem } = await load("features/notifications/_components/notification-item.tsx");

const messages = Object.fromEntries(["ar", "en"].map((locale) => [locale, JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)))]));
const props = { userId: "d1", timeZone: "Africa/Cairo", currency: "EGP" };
const realFetch = globalThis.fetch;
let client;
beforeEach(() => {
    environmentManager.setIsServer(() => false);
    client = new QueryClient();
    globalThis.fetch = () => assert.fail("No test may reach a server");
});
afterEach(() => client.clear());
after(() => {
    globalThis.fetch = realFetch;
    return stop({ $disconnect() {} });
});

const render = (element, locale = "ar", searchParams = "") =>
    renderToStaticMarkup(
        h(NextIntlClientProvider, { locale, messages: messages[locale], timeZone: "UTC", onError: assert.fail },
            h(QueryClientProvider, { client }, h(NuqsTestingAdapter, { searchParams }, element))),
    );

const account = { id: "d1", number: 18, name: "Karim", username: "karim", phone: "01055550001", isAvailable: true, availability: "BUSY", state: "ON_THE_WAY", availabilityVersion: "2026-06-27T11:00:00.000Z" };
const address = { formattedAddress: "12 Test Street", latitude: 30.044421, longitude: 31.235712, buildingNumber: "12", floor: null, apartment: "7", landmark: null, deliveryNotes: "Ring twice", zoneName: "Downtown" };
const card = { attemptId: "a1", orderNumber: 421, assignedAt: "2026-06-27T11:41:00.000Z", customerName: "Mona", customerPhone: "01112223334", total: "120.50", paymentStatus: "UNPAID", cashToCollect: "120.50" };
const active = { ...card, status: "ASSIGNED", address, items: [{ id: "i", productNameAr: "كبدة", productNameEn: "Liver", variantNameAr: "فينو", variantNameEn: "Fino", quantity: 2, weightGrams: null, extras: [{ id: "e", nameAr: "طحينة", nameEn: "Tahini", quantityPerItem: 1 }] }] };
const delivered = { attemptId: "a1", orderNumber: 421, completedAt: "2026-06-27T12:06:00.000Z", status: "DELIVERED", collected: "120.50" };
// The list's answer, on the way with orders from before trips unless said otherwise
const work = (orders, changes) => ({ isAvailable: true, state: orders.length ? "ON_THE_WAY" : "AVAILABLE", trip: null, orders, today: { delivered: 0, failed: 0 }, ...changes });
const failed = { attemptId: "a2", orderNumber: 422, completedAt: "2026-06-27T12:06:00.000Z", status: "FAILED", failureReason: "OTHER", failureNote: "Street closed" };

test("home shows the orders, or where to go when there are none", () => {
    client.setQueryData(keys.account("d1"), account);
    client.setQueryData(keys.orders("d1"), work([{ ...card, address }], { today: { delivered: 3, failed: 1 } }));
    for (const locale of ["ar", "en"]) {
        const html = render(h(DriverHome, props), locale);
        for (const text of ["#B-421", "Mona", "01112223334", "120.50", "Karim", 'href="/driver/orders/a1"', messages[locale].Driver.availability.states.ON_THE_WAY]) assert.ok(html.includes(text), text);
        // Cairo is three hours ahead in June
        assert.match(html, /2:41/);
    }
    client.setQueryData(keys.orders("d1"), work([]));
    const empty = render(h(DriverHome, props));
    for (const text of [messages.ar.Driver.home.empty.title, messages.ar.Driver.home.empty.available]) assert.ok(empty.includes(text), text);
});

test("the trip card counts what is left, and a waiting trip shows no order", () => {
    client.setQueryData(keys.account("d1"), account);
    const trip = { id: "t", status: "ON_THE_WAY", orderCount: 3, remaining: 2, delivered: 1, failed: 0, dispatchedAt: card.assignedAt, remainingCash: "241.00" };
    const paid = { ...card, address, attemptId: "a9", paymentStatus: "COLLECTED", cashToCollect: "0.00" };
    for (const locale of ["ar", "en"]) {
        const t = messages[locale].Driver;
        const has = (html, text) => html.includes(text.replaceAll("'", "&#x27;"));

        client.setQueryData(keys.orders("d1"), work([paid], { trip }));
        const moving = render(h(DriverHome, props), locale);
        for (const text of [t.home.trip.title, t.home.trip.remainingCash, locale === "ar" ? ">241 ج.م<" : ">EGP 241<", t.home.payment.COLLECTED, t.availability.states.ON_THE_WAY]) assert.ok(has(moving, text), text);

        // Only the count before leaving: no order, no money, and no "nothing assigned"
        client.setQueryData(keys.orders("d1"), work([], {
            isAvailable: false, state: "PREPARING", trip: { ...trip, status: "PREPARING", delivered: 0, orderCount: 2, dispatchedAt: null, remainingCash: null },
        }));
        const waiting = render(h(DriverHome, props), locale);
        for (const text of [t.home.trip.waiting, t.availability.states.PREPARING, t.availability.offWhileWorking]) assert.ok(has(waiting, text), text);
        for (const text of ['href="/driver/orders/', t.home.empty.title, t.home.trip.remainingCash]) assert.equal(has(waiting, text), false, text);
    }
});

test("another account on the same phone never sees the last one's data", () => {
    client.setQueryData(keys.orders("d1"), work([{ ...card, address }]));
    assert.equal(render(h(DriverHome, { ...props, userId: "d2" })).includes("Mona"), false);
});

test("an open order can be called, found on Google Maps, and ended", () => {
    client.setQueryData(keys.order("d1", "a1"), active);
    for (const [locale, item, extra] of [["ar", "كبدة (فينو)", "طحينة × 2"], ["en", "Liver (Fino)", "Tahini × 2"]]) {
        const html = render(h(DriverOrder, { ...props, attemptId: "a1" }), locale);
        const t = messages[locale].Driver;
        for (const text of ['href="tel:01112223334"', "https://www.google.com/maps/dir/?api=1&amp;destination=30.044421%2C31.235712", item, extra, "Ring twice", t.deliver.button]) assert.ok(html.includes(text), text);
        assert.equal((html.match(/aria-haspopup="dialog"/g) ?? []).length, 2);
    }
    client.setQueryData(keys.order("d1", "a1"), { ...active, address: null });
    const html = render(h(DriverOrder, { ...props, attemptId: "a1" }));
    assert.ok(html.includes(messages.ar.Driver.details.noAddress));
    assert.equal(html.includes("google.com/maps"), false);
});

test("a finished order is a receipt, with no way to end it again", () => {
    for (const [receipt, texts] of [[delivered, ["120.50", "outcome=delivered"]], [failed, ["Street closed", "outcome=failed"]]]) {
        client.setQueryData(keys.order("d1", receipt.attemptId), receipt);
        const html = render(h(DriverOrder, { ...props, attemptId: receipt.attemptId }));
        for (const text of texts) assert.ok(html.includes(text), text);
        for (const gone of ["tel:", "<button", "google.com/maps"]) assert.equal(html.includes(gone), false, gone);
    }
});

test("the history follows the link", () => {
    const pagination = { page: 1, limit: 10, total: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false };
    client.setQueryData(keys.history("d1", { outcome: "delivered", page: 1, limit: 10 }), { data: [{ ...delivered, customerName: "Mona" }], pagination });
    client.setQueryData(keys.history("d1", { outcome: "failed", page: 1, limit: 10 }), { data: [{ ...failed, customerName: "Hany" }], pagination });
    const html = render(h(DeliveryHistory, props));
    assert.ok(html.includes("Mona") && !html.includes("Hany"));
    const other = render(h(DeliveryHistory, props), "ar", "?outcome=failed");
    assert.ok(other.includes("Hany") && other.includes(messages.ar.Driver.failureReasons.OTHER));
});

test("the account and availability pages show what is saved", () => {
    client.setQueryData(keys.account("d1"), account);
    const html = render(h(AccountMenu, { userId: "d1" }));
    for (const text of ["DRV-018", "Karim", "/driver/account/availability", "/driver/account/password", messages.ar.Driver.signOut.button]) assert.ok(html.includes(text), text);
    // Busy comes from the order in hand, the switch itself is still on
    const radios = render(h(AvailabilityForm, { userId: "d1" })).match(/<[a-z]+[^>]*role="radio"[^>]*>/g);
    assert.deepEqual(radios.map((tag) => tag.includes('aria-checked="true"')), [true, false]);
});

test("the bottom bar marks the open page and leaves an order's page alone", () => {
    for (const [path, active] of [["/driver", "/driver"], ["/driver/notifications", "/driver"], ["/driver/history", "/driver/history"], ["/driver/account/password", "/driver/account"]]) {
        globalThis.testPathname = path;
        const links = render(h(DriverNav)).match(/<a [^>]*>/g);
        assert.equal(links.length, 3);
        assert.deepEqual(links.filter((link) => link.includes('aria-current="page"')).map((link) => /href="([^"]+)"/.exec(link)[1]), [active]);
    }
    globalThis.testPathname = "/driver/orders/a1";
    assert.equal(render(h(DriverNav)), "");
});

test("an old assignment alert says what happened then, not that the order is still with the driver", () => {
    const words = {
        ar: ["تم تكليفك بطلب", "المطعم كلّفك بطلب #B-421 وقت الإشعار ده. طلباتك الحالية هتلاقيها في صفحة الطلبات."],
        en: ["You were assigned an order", "Order #B-421 was assigned to you at the time of this notification. Your orders page shows what you have now."],
    };
    for (const [locale, texts] of Object.entries(words)) {
        for (const isRead of [false, true]) {
            const notification = { id: "n", type: "DRIVER_ASSIGNED", orderNumber: 421, createdAt: card.assignedAt, isRead };
            const html = render(h(NotificationItem, { notification, userId: "d1", ordersHref: "/driver" }), locale);
            const text = html.replace(/<[^>]+>/g, "");
            for (const part of texts) assert.ok(text.includes(part), part);
            assert.match(html, /<bdi[^>]*>#B-421<\/bdi>/);
            assert.ok(html.includes(`dateTime="${card.assignedAt}"`));
            assert.ok(html.includes('href="/driver"'));
        }
    }
});

test("each audience reads its own words for the same delivery", () => {
    const base = { id: "n", orderNumber: 421, isRead: false };
    for (const locale of ["ar", "en"]) {
        const t = messages[locale].Notifications;
        for (const [notification, ordersHref, title, href] of [
            [{ ...base, type: "DELIVERY_FAILED", orderId: "o1" }, "/admin/orders", t.adminOutcomes.DELIVERY_FAILED.title, "/admin/orders/o1"],
            [{ ...base, type: "DELIVERY_FAILED" }, "/account/orders", t.types.DELIVERY_FAILED.title, "/account/orders/421"],
            [{ ...base, type: "DELIVERY_REVIEW_CLOSED" }, "/account/orders", t.types.DELIVERY_REVIEW_CLOSED.title, "/account/orders/421"],
            [{ ...base, type: "DRIVER_ASSIGNED", createdAt: card.assignedAt }, "/driver", t.driver.DRIVER_ASSIGNED.title, "/driver"],
        ]) {
            const html = render(h(NotificationItem, { notification, userId: "u", ordersHref }), locale);
            assert.ok(html.includes(title.replaceAll("'", "&#x27;")), title);
            assert.ok(html.includes(`href="${href}"`), href);
        }
    }
});
