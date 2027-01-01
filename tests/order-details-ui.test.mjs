import assert from "node:assert/strict";
import fs from "node:fs";
import { after, afterEach, beforeEach, test } from "node:test";
import { environmentManager, hashKey, QueryClient, QueryClientProvider, QueryObserver } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, stop } from "./setup.mjs";

const list = "app/[locale]/(admin)/admin/orders";
const page = `${list}/[orderId]`;
const feature = "features/admin-orders";
const { OrderDetails } = await load(`${page}/_components/order-details.tsx`);
const { OrderDetailsSkeleton } = await load(`${page}/_components/order-details-skeleton.tsx`);
const { getExtraPlaces, getOrderState, splitLineTotal } = await load(`${page}/_utils/order-details.utils.ts`);
const { useOrdersColumns } = await load(`${list}/_components/orders-columns.tsx`);
const { AdminBreadcrumbs } = await load("app/[locale]/(admin)/_components/admin-breadcrumbs.tsx");
const { adminOrderDetailsOptions } = await load(`${feature}/_hooks/use-admin-order-details.ts`);
const { adminOrdersKeys: keys } = await load(`${feature}/_utils/admin-orders-query.utils.ts`);
const { getOrderHref } = await load(`${feature}/_utils/orders-filters.utils.ts`);
const { DeliveryFailureReason, OrderAction, OrderStatus } = await load("../generated/prisma/enums.ts");

const realFetch = globalThis.fetch;
let client;
let requests;
let answer;
beforeEach(() => {
    environmentManager.setIsServer(() => false);
    client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } });
    requests = [];
    // No test may reach a real server
    globalThis.fetch = (url, { signal } = {}) => {
        requests.push({ url, signal });
        return new Promise((resolve, reject) => {
            signal?.addEventListener("abort", () => reject(signal.reason));
            Promise.resolve().then(() => answer(url)).then(resolve, reject);
        });
    };
});
afterEach(() => client.clear());
after(() => {
    globalThis.fetch = realFetch;
    return stop({ $disconnect() {} });
});

test("the page only keeps asking while a driver has the order", () => {
    const { refetchInterval } = adminOrderDetailsOptions({ userId: "a1", orderId: "o1" });
    const every = (status, error = null) => refetchInterval({ state: { data: { success: true, data: { status } }, error } });
    for (const status of Object.values(OrderStatus)) assert.equal(every(status), status === "OUT_FOR_DELIVERY" ? 10_000 : false, status);
    assert.equal(every("OUT_FOR_DELIVERY", new Error("", { cause: 401 })), false);
    // A server or network problem can pass, so it keeps trying
    for (const cause of [500, undefined]) assert.equal(every("OUT_FOR_DELIVERY", new Error("", { cause })), 10_000);
    assert.equal(refetchInterval({ state: { data: undefined, error: null } }), false);
});

const messages = (locale) => JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)));
const intl = (locale, element) =>
    renderToStaticMarkup(h(NextIntlClientProvider, { locale, messages: messages(locale), timeZone: "UTC" }, element));
const getText = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();

const driver = { id: "d1", number: 1, name: "Karim", phone: "01033345678" };
const admin = { id: "a1", name: "Maryam" };
const attempt = (data) => ({
    id: "t1", attemptNumber: 1, status: "ASSIGNED", driver, assignedAt: "2026-06-27T11:41:00.000Z", assignedBy: admin, completedAt: null,
    failureReason: null, failureNote: null, resolution: null, resolutionNote: null, resolvedAt: null, resolvedBy: null, ...data,
});
const failedAttempt = (data) => attempt({
    status: "FAILED", completedAt: "2026-06-27T12:06:00.000Z", failureReason: "NO_ANSWER", failureNote: "Two tries", ...data,
});
const event = (action, data) => ({
    id: action, action, fromStatus: null, toStatus: "PENDING", reason: null, createdAt: "2026-06-27T11:26:00.000Z", actor: null, ...data,
});
const item = {
    id: "i1", productNameAr: "سندوتش كبدة", productNameEn: "Liver sandwich", categoryNameAr: "سندوتشات", variantNameAr: "فينو",
    variantNameEn: "Fino", quantity: 2, weightGrams: null, unitPrice: "60.00", lineTotal: "130.00", customerNotes: "بدون شطة",
    extras: [{ id: "e1", nameAr: "طحينة", nameEn: "Tahini", quantityPerItem: 1, unitPrice: "5.00" }],
};
const address = {
    formattedAddress: "المعادي، شارع ٩", latitude: 29.960123, longitude: 31.257601, buildingNumber: "12", floor: "2", apartment: "7",
    landmark: "بجوار الصيدلية", deliveryNotes: "اتصل عند الوصول", zoneName: "المعادي",
};
const order = {
    id: "order-1", number: 1042, status: "PENDING", createdAt: "2026-06-27T11:26:00.000Z", updatedAt: "2026-06-27T11:26:00.000Z",
    deliveredAt: null, customer: { name: "نور أحمد", phone: "01012345678" }, deliveryAddress: address, items: [item],
    subtotal: "130.00", couponCode: null, discount: "0.00", deliveryFee: "34.00", total: "164.00", paymentMethod: "CASH_ON_DELIVERY", paymentStatus: "UNPAID",
    driver: null, deliveryAttempts: [], events: [event("CREATED", { actor: { id: "c1", name: "نور أحمد" } })],
};

const open = ({ locale = "en", orderId = "order-1", userId = "admin-1", searchParams = "", currency = "EGP" } = {}) =>
    intl(locale, h(QueryClientProvider, { client }, h(NuqsTestingAdapter, { searchParams },
        h(OrderDetails, { userId, orderId, timeZone: "Africa/Cairo", currency, canCancel: true }))));
const show = (data, options) => {
    client.setQueryData(keys.detail("admin-1", "order-1"), { success: true, data: { ...order, ...data } });
    return open(options);
};
const text = (data, options) => getText(show(data, options));
const banner = (html) => html.match(/<div data-slot="alert" role="note".*?<\/div><\/div>|<div data-slot="alert" role="note".*?<\/div>/)?.[0];
const fail = async (cause) => {
    answer = cause ? () => Response.json({ error: "private detail" }, { status: cause }) : () => { throw new TypeError("Failed to fetch"); };
    await client.fetchQuery({ ...adminOrderDetailsOptions({ userId: "admin-1", orderId: "order-1" }), retry: false, staleTime: 0 }).catch(() => {});
};

test("view gives the order's id, not its number", () => {
    let columns;
    const opened = [];
    const onViewOrder = (id) => opened.push(id);
    function Page() {
        columns = useOrdersColumns({ timeZone: "UTC", currency: "EGP", onViewOrder });
        return null;
    }
    intl("en", h(Page));
    const cell = columns.at(-1).cell({ row: { original: { id: "sample-1042", number: 1042 } } });
    const button = [cell.props.children].flat().find((child) => child?.props?.onClick);
    assert.equal(button.props.disabled, false);
    button.props.onClick();
    assert.deepEqual(opened, ["sample-1042"]);
});

test("the list's filters go to the order's page and back, the search never does", () => {
    const filters = { page: 3, limit: 10, sort: "asc", sortBy: "total", status: "PENDING", driverId: undefined, date: "2026-06-27", search: "01012345678" };
    const href = getOrderHref("sample-1042", filters);
    const url = new URL(href, "http://test");
    assert.equal(url.pathname, "/admin/orders/sample-1042");
    assert.deepEqual(Object.fromEntries(url.searchParams), { page: "3", sort: "asc", sortBy: "total", status: "PENDING", date: "2026-06-27" });
    const back = show({}, { searchParams: url.search }).match(/<a href="([^"]+)"/)[1].replaceAll("&amp;", "&");
    assert.equal(back, `/admin/orders${url.search}`);
});

test("the way back is the plain list without filters, and never another site", () => {
    const back = (searchParams) => show({}, { searchParams }).match(/<a href="([^"]+)"/)[1];
    for (const query of ["", "?from=https://evil.test", "?returnUrl=//evil.test&page=abc&status=//evil.test", "?search=01012345678"]) {
        assert.equal(back(query), "/admin/orders");
    }
});

test("the breadcrumbs lead back to the orders", () => {
    const crumbs = (path) => {
        globalThis.testPathname = path;
        return intl("en", h(AdminBreadcrumbs));
    };
    assert.match(getText(crumbs("/admin/orders/sample-1")), /Orders Order details$/);
    assert.ok(crumbs("/admin/orders/sample-1").includes('href="/admin/orders"'));
    assert.match(getText(crumbs("/admin/orders")), /Admin panel Orders$/);
});

test("one request, with its own key for every account and order", async () => {
    const key = (userId, orderId) => hashKey(adminOrderDetailsOptions({ userId, orderId }).queryKey);
    assert.deepEqual(keys.detail("a", "o"), ["admin", "a", "orders", "detail", "o"]);
    assert.equal(new Set([key("a", "1"), key("a", "2"), key("b", "1")]).size, 3);

    answer = () => Response.json({ success: true, data: order });
    const options = adminOrderDetailsOptions({ userId: "admin-1", orderId: "order-1" });
    const results = await Promise.all([client.fetchQuery(options), client.fetchQuery(options)]);
    assert.deepEqual(results[0].data, order);
    assert.deepEqual(requests.map(({ url }) => url), ["/api/admin/orders/order-1"]);
});

test("nothing is asked for without an account or with a broken id", async () => {
    const observer = new QueryObserver(client, adminOrderDetailsOptions({ userId: undefined, orderId: "order-1" }));
    observer.subscribe(() => {})();
    for (const orderId of ["%20", "a b", "../orders", "a".repeat(101), ""]) {
        await assert.rejects(client.fetchQuery(adminOrderDetailsOptions({ userId: "a", orderId })), (error) => error.cause === 400);
    }
    assert.equal(requests.length, 0);
});

test("another order or another account starts empty", () => {
    show({});
    for (const html of [open({ orderId: "order-2" }), open({ userId: "admin-2" })]) {
        assert.ok(html.includes('data-slot="skeleton"') && !html.includes("01012345678") && !html.includes("1042"));
    }
    assert.equal(adminOrderDetailsOptions({ userId: "a", orderId: "1" }).placeholderData, undefined);
});

test("leaving stops the request, and only temporary failures are tried again", async () => {
    answer = () => new Promise(() => {});
    const observer = new QueryObserver(client, adminOrderDetailsOptions({ userId: "a", orderId: "order-1" }));
    const leave = observer.subscribe(() => {});
    await new Promise((resolve) => setTimeout(resolve, 5));
    leave();
    assert.ok(requests[0].signal.aborted);

    for (const [status, count] of [[401, 1], [403, 1], [404, 1], [500, 3]]) {
        requests = [];
        answer = () => Response.json({}, { status });
        await client.fetchQuery({ ...adminOrderDetailsOptions({ userId: "b", orderId: `o${status}` }), retryDelay: 0 }).catch(() => {});
        assert.equal(requests.length, count, String(status));
    }
});

test("each problem has its own message, and private data goes away", async () => {
    for (const [status, title, action] of [
        [404, "Order not found"], [401, "Your session has ended", "Sign in"], [403, "You can't view this order"],
        [500, "We couldn't load the order", "Try again"], [null, "We couldn't load the order", "Try again"],
    ]) {
        client.clear();
        await fail(status);
        const html = getText(open());
        assert.ok(html.includes(title) && html.includes("Orders list") && !html.includes("private detail"), title);
        assert.equal(html.includes("Try again"), action === "Try again");
        assert.equal(html.includes("Sign in"), status === 401);
    }
    for (const status of [401, 403, 404]) {
        client.clear();
        show({});
        await fail(status);
        assert.ok(!open().includes("01012345678"), String(status));
    }
});

test("a failed refresh keeps the order and says so", async () => {
    show({});
    await fail(500);
    const html = getText(open());
    assert.ok(html.includes("01012345678") && html.includes("may be out of date") && html.includes("Try again"));
});

test("loading shows the page's shape and a way back", () => {
    const html = open();
    assert.ok(html.includes('data-slot="skeleton"') && html.includes("Loading the order…") && html.includes('href="/admin/orders"'));
    assert.ok(intl("ar", h(OrderDetailsSkeleton)).includes("جارٍ تحميل الطلب…"));
});

test("every status has a title and a badge in both languages", () => {
    for (const status of Object.values(OrderStatus)) {
        for (const locale of ["ar", "en"]) {
            const { OrderStatus: names, Admin } = messages(locale);
            const html = text({ status }, { locale });
            const heading = Admin.Orders.Details.headings[status].replace(/<ltr>.*/, "").trim();
            assert.ok(html.startsWith(heading) && html.includes(names[status]), `${locale} ${status}`);
        }
    }
    assert.match(show({}, { locale: "ar" }), /<h1[^>]*>الطلب <span dir="ltr">#1042<\/span>/);
});

test("the banner tells what was saved", () => {
    const note = (data) => getText(banner(show(data)) ?? "");
    const lastDriver = (attemptStatus) => ({ ...driver, attemptStatus });

    assert.equal(note({}), "");
    assert.match(note({ status: "IN_PROGRESS" }), /^Order accepted/);
    const assigned = { status: "OUT_FOR_DELIVERY", driver: lastDriver("ASSIGNED"), deliveryAttempts: [attempt()] };
    assert.match(note(assigned), /on its way.*Driver: Karim · Assigned: .*14:41/);
    assert.equal(note({ status: "OUT_FOR_DELIVERY" }), "The order is on its way to the customer");
    assert.match(
        note({ ...assigned, deliveryAttempts: [failedAttempt({ resolution: "REASSIGNED" }), attempt({ id: "t2", attemptNumber: 2 })] }),
        /went out again/,
    );
    const delivered = { status: "DELIVERED", driver: lastDriver("DELIVERED"), deliveryAttempts: [attempt({ status: "DELIVERED" })] };
    assert.match(note({ ...delivered, deliveredAt: "2026-06-27T12:06:00.000Z" }), /^Order completed .*15:06 · Driver: Karim/);
    assert.equal(note({ status: "DELIVERED" }), "Order completed");
    for (const [status, action] of [["REJECTED", "REJECTED"], ["CANCELLED", "CANCELLED"]]) {
        assert.match(note({ status, events: [event(action, { reason: "Out of stock" })] }), /Reason: Out of stock/);
        assert.ok(!note({ status, events: [] }).includes("Reason"));
    }
});

test("open and closed failures look different", () => {
    const failed = (data) => ({ status: "FAILED_DELIVERY", driver: { ...driver, attemptStatus: "FAILED" }, deliveryAttempts: [failedAttempt(data)] });
    const openFailure = text(failed());
    assert.ok(openFailure.startsWith("Failed delivery review"));
    assert.match(openFailure, /isn't answering the phone Driver: Karim · Failed: .*15:06 · Note: Two tries/);

    const closed = text(failed({ resolution: "CLOSED", resolutionNote: "Called back", resolvedAt: "2026-06-27T13:00:00.000Z" }));
    assert.ok(closed.startsWith("Failed delivery closed") && !closed.includes("Failed delivery review"));
    assert.match(closed, /was closed .*isn't answering.*Closed: .*16:00 · Note: Called back/);
    // It never is a status of its own
    assert.ok(closed.includes(messages("en").OrderStatus.FAILED_DELIVERY));

    assert.equal(getOrderState({ ...order, ...failed({ resolution: "REASSIGNED" }) }), "FAILED_DELIVERY");
    assert.equal(banner(show(failed({ resolution: "REASSIGNED" }))), undefined);
    for (const locale of ["ar", "en"]) {
        for (const failureReason of Object.values(DeliveryFailureReason)) {
            assert.ok(text(failed({ failureReason }), { locale }).includes(messages(locale).Admin.Orders.Details.failureReasons[failureReason]));
        }
    }
});

test("extras are part of the item's total and never counted twice", () => {
    assert.deepEqual(splitLineTotal(item), { base: 120, extras: [10] });
    const html = text({});
    assert.match(html, /2 × Liver sandwich · Fino EGP 60 each EGP 120 Extra · Tahini × 2 EGP 10 Item total EGP 130/);
    assert.ok(!html.includes("140"));
    assert.match(html, /Subtotal EGP 130 Delivery fee EGP 34 Total EGP 164/);
});

test("amounts stay exact with weights, several extras and piasters", () => {
    const extras = [{ unitPrice: "0.10", quantityPerItem: 3 }, { unitPrice: "0.20", quantityPerItem: 1 }];
    // 0.1 * 3 + 0.2 isn't 0.5 with normal decimals
    assert.deepEqual(splitLineTotal({ unitPrice: "0.70", quantity: 1, weightGrams: null, lineTotal: "1.20", extras }), { base: 0.7, extras: [0.3, 0.2] });
    assert.deepEqual(splitLineTotal({ unitPrice: "9999999.99", quantity: 100, weightGrams: null, lineTotal: "999999999.00", extras: [] }), { base: 999999999, extras: [] });
    // 350 g at 400.50 is 140.175
    for (const lineTotal of ["140.18", "140.17"]) {
        assert.equal(splitLineTotal({ unitPrice: "400.50", quantity: 1, weightGrams: 350, lineTotal, extras: [] }).base, Number(lineTotal));
    }
    // The saved total wins when the parts don't add up
    assert.equal(splitLineTotal({ ...item, lineTotal: "77.70" }), null);
    const odd = text({ items: [{ ...item, lineTotal: "77.70" }] });
    assert.ok(odd.includes("EGP 77.70") && !odd.includes("EGP 120") && !odd.includes("EGP 10 "));

    const weighted = text({ items: [{ ...item, id: "w", weightGrams: 350, quantity: 1, unitPrice: "400.50", lineTotal: "140.18", extras: [] }, item] });
    assert.match(weighted, /350 g EGP 400.50 per kg EGP 140.18/);
    assert.ok(weighted.includes("Item total EGP 130"));
});

test("names follow the language and fall back to Arabic", () => {
    assert.ok(text({}, { locale: "ar" }).includes("2 × سندوتش كبدة · فينو"));
    const old = { ...item, productNameEn: null, variantNameEn: null, extras: [{ ...item.extras[0], nameEn: null }] };
    const html = text({ items: [old] });
    assert.ok(html.includes("سندوتش كبدة · فينو") && html.includes("Extra · طحينة"));
});

test("notes stay with what they belong to, and payment doesn't follow the delivery", () => {
    const html = text({ status: "DELIVERED", currency: "AED" }, { currency: "AED" });
    assert.match(html, /Delivery note اتصل عند الوصول Items/);
    assert.match(html, /Item note بدون شطة/);
    assert.ok(html.includes("Not collected yet") && html.includes("AED 164"));
    assert.ok(text({ paymentStatus: "COLLECTED", deliveryFee: "0.00" }).includes("Delivery fee EGP 0 "));
});

test("the driver row says if the driver still has the order", () => {
    for (const [attemptStatus, words] of [["ASSIGNED", "Has the order now"], ["DELIVERED", "Delivered the order"], ["FAILED", "Their delivery failed"]]) {
        assert.ok(text({ driver: { ...driver, attemptStatus } }).includes(`Driver Karim · 01033345678 ${words}`));
    }
    assert.ok(text({ driver: { ...driver, phone: null, attemptStatus: "ASSIGNED" } }).includes("Driver Karim Has the order now"));
    assert.ok(text({}).includes("Driver Not assigned"));
});

test("the address isn't repeated, and a missing one is never made up", () => {
    assert.deepEqual(getExtraPlaces(address), { landmark: "بجوار الصيدلية", zoneName: null });
    const html = show({});
    assert.ok(getText(html).includes("Building 12 · Floor 2 · Apartment 7 · بجوار الصيدلية Activity"));
    // There is no map key in the tests, the address is still there
    assert.ok(html.includes("The map isn&#x27;t available") && html.includes("المعادي، شارع ٩"));
    const missing = text({ deliveryAddress: null });
    assert.ok(missing.includes("No address is saved") && missing.includes("Delivery note None") && !missing.includes("map isn't"));
});

test("the activity keeps the server's order and doesn't guess a driver", () => {
    const actions = Object.values(OrderAction);
    const events = actions.map((action, i) => event(action, {
        createdAt: `2026-06-${i < 9 ? 27 : 28}T11:${String(i).padStart(2, "0")}:00.000Z`, actor: i % 2 ? admin : null, reason: action === "REJECTED" ? "Out of stock" : null,
    }));
    const data = { events, driver: { ...driver, attemptStatus: "ASSIGNED" } };
    for (const locale of ["ar", "en"]) {
        const log = show(data, { locale }).match(/<ol.*<\/ol>/)[0];
        const rows = log.match(/<li.*?<\/li>/g).map(getText);
        const names = messages(locale).Admin.Orders.Details.Activity.actions;
        rows.forEach((row, i) => assert.ok(row.startsWith(names[actions[i]]), row));
        assert.ok(!log.includes("Karim"));
    }
    const rows = show(data).match(/<li.*?<\/li>/g);
    assert.ok(getText(rows[1]).includes("By Maryam") && !getText(rows[0]).includes("By"));
    assert.equal(rows.filter((row) => row.includes("Reason: Out of stock")).length, 1);
    // The restaurant's time, and the day only when it's another one
    assert.match(rows[0], /dir="ltr"[^>]*>14:00</);
    assert.ok(!rows[0].includes("block") && rows[9].includes(">June 28, 2026</span>"));
    assert.ok(text({ events: [] }).includes("No activity recorded"));
});

test("an order with nothing but the basics still opens", () => {
    for (const locale of ["ar", "en"]) {
        assert.ok(text({ deliveryAddress: null, items: [], events: [] }, { locale }).includes("1042"));
    }
    assert.ok(text({ items: [] }).includes("No items are saved"));
});
