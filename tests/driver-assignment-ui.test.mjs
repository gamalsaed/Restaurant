import assert from "node:assert/strict";
import fs from "node:fs";
import { after, afterEach, before, beforeEach, test } from "node:test";
import { environmentManager, MutationObserver, onlineManager, QueryClient, QueryClientProvider, QueryObserver } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { addOrder, adminOrderDetails, adminOrders, driverOptions, orderAction, prisma, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";
import { dispatch } from "./trip.helpers.mjs";

const page = "app/[locale]/(admin)/admin/orders/[orderId]";
const feature = "features/admin-orders";
const { OrderDetails } = await load(`${page}/_components/order-details.tsx`);
const { DriverDialog } = await load(`${page}/_components/driver-dialog.tsx`);
const { DriverList } = await load(`${page}/_components/driver-list.tsx`);
const { OrderActionSuccess } = await load(`${page}/_components/order-action-success.tsx`);
const { canConfirmDriver, getDriverCode, getSelectedDriver } = await load(`${page}/_utils/driver-dialog.utils.ts`);
const { AlertDialog } = await load("components/ui/alert-dialog.tsx");
const { adminOrderActionOptions } = await load(`${feature}/_hooks/use-admin-order-actions.ts`);
const { adminOrderDetailsOptions } = await load(`${feature}/_hooks/use-admin-order-details.ts`);
const { driverOptionsOptions } = await load(`${feature}/_hooks/use-driver-options.ts`);
const { adminOrdersKeys: keys } = await load(`${feature}/_utils/admin-orders-query.utils.ts`);
const { getOrderActionProblem, isDriverProblem } = await load(`${feature}/_utils/admin-order-actions.utils.ts`);

const realFetch = globalThis.fetch;
let client, requests, answer, admin, customer;
before(async () => {
    admin = await signUp({ role: "admin", name: "Maryam" });
    customer = await signUp();
});
beforeEach(() => {
    environmentManager.setIsServer(() => false);
    client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0, retryOnMount: false } } });
    requests = [];
    // No test may reach a real server
    globalThis.fetch = (url, { signal, method = "GET", body } = {}) => {
        const request = { url, method, body, signal };
        requests.push(request);
        return new Promise((resolve, reject) => {
            signal?.addEventListener("abort", () => reject(signal.reason));
            Promise.resolve().then(() => answer(request)).then(resolve, reject);
        });
    };
});
afterEach(() => {
    onlineManager.setOnline(true);
    client.clear();
});
after(() => {
    globalThis.fetch = realFetch;
    return stop(prisma);
});

const wait = (ms = 5) => new Promise((resolve) => setTimeout(resolve, ms));
const settle = async () => {
    do await wait();
    while (client.isFetching());
};
const messages = (locale) => JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)));
const intl = (locale, element) =>
    renderToStaticMarkup(h(NextIntlClientProvider, { locale, messages: messages(locale), timeZone: "UTC" }, element));
const getText = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();
const buttons = (html) => (html.match(/<button.*?<\/button>/g) ?? []).map(getText);

const karim = { id: "d1", number: 1, name: "Karim", phone: "01033345678", isAvailable: true, activeOrders: 0, availability: "AVAILABLE", canAssign: true };
const tarek = { ...karim, id: "d2", number: 12, name: "Tarek", activeOrders: 2, availability: "BUSY", canAssign: false };
const saif = { ...karim, id: "d3", number: 1234, name: "Saif", phone: null, isAvailable: false, availability: "UNAVAILABLE", canAssign: false };
const pageOf = (data, more = {}) => ({ success: true, data, pagination: { page: 1, limit: 5, total: data.length, totalPages: data.length ? 1 : 0, hasNextPage: false, hasPreviousPage: false, ...more } });

const order = (data) => ({
    id: "order-1", number: 1042, status: "IN_PROGRESS", createdAt: "2026-06-27T11:26:00.000Z", updatedAt: "2026-06-27T11:26:00.000Z", deliveredAt: null,
    customer: { name: "نور", phone: "01012345678" }, deliveryAddress: null, items: [], subtotal: "130.00", couponCode: null, discount: "0.00", deliveryFee: "34.00", total: "164.00",
    paymentMethod: "CASH_ON_DELIVERY", paymentStatus: "UNPAID", driver: null, deliveryAttempts: [], events: [], ...data,
});
const ids = { userId: "admin-1", orderId: "order-1" };
const detailKey = keys.detail("admin-1", "order-1");
const filters = { page: 1, limit: 10, sort: "desc", sortBy: "createdAt" };
const query = { page: 1, limit: 5 };
const options = (changes = {}, orderId = "order-1", userId = "admin-1") => driverOptionsOptions({ userId, orderId, query: { ...query, ...changes } });
const setOrder = (data) => client.setQueryData(detailKey, { success: true, data: order(data) });
const watch = (watched) => {
    const observer = new QueryObserver(client, watched);
    const leave = observer.subscribe(() => {});
    return { observer, leave };
};
const act = (request, target = ids) => new MutationObserver(client, adminOrderActionOptions(client, target)).mutate(request);
const saved = (action = "ASSIGNED") => Response.json({ success: true, data: { id: "order-1", number: 1042, status: "OUT_FOR_DELIVERY", action, eventId: "e1", updatedAt: "2026-06-27T12:00:00.000Z", deliveryAttempt: { id: "t2", attemptNumber: 1, status: "ASSIGNED", assignedAt: "2026-06-27T12:00:00.000Z", driver: { id: "d1", number: 1, name: "Karim", phone: null } } } });
const posts = () => requests.filter(({ method }) => method === "POST");
const assign = { action: "assign", driverId: "d1" };
const reassign = { action: "reassign", driverId: "d1", expectedAttemptId: "t1" };

const picker = (changes) => ({ drivers: [karim, tarek, saif], pagination: pageOf([1, 2, 3]).pagination, selectedId: null, isWaiting: false, isLoading: false, isError: false, isFetching: false, setPage() {}, select() {}, refetch() {}, ...changes });
const list = (changes, locale = "en") => intl(locale, h(DriverList, { picker: picker(changes), labelId: "x" }));
const radios = (html) => (html.match(/<[a-z]+[^>]*role="radio"[^>]*>/g) ?? []).map((tag) => [/aria-checked="true"/.test(tag), /aria-disabled="true"/.test(tag)]);

test("every driver is shown with their real data, and only canAssign decides who can be chosen", () => {
    for (const [locale, words] of [
        ["en", ["Available", "On the way", "Unavailable", "No active orders", "2 active orders", "Can't be assigned now"]],
        ["ar", ["متاح", "في الطريق", "غير متاح", "لا طلبات نشطة", "طلبان نشطان", "غير قابل للتعيين الآن"]],
    ]) {
        const html = list({}, locale);
        const text = getText(html);
        for (const part of ["Karim", "Tarek", "Saif", "01033345678", "DRV-001", "DRV-012", "DRV-1234", ...words]) assert.ok(text.includes(part), part);
        // Nobody is chosen at the start
        assert.deepEqual(radios(html), [[false, false], [false, true], [false, true]]);
        assert.match(html, /role="radiogroup"/);
    }
    // The other fields say yes, the server says no
    assert.deepEqual(radios(list({ drivers: [{ ...karim, canAssign: false }, { ...tarek, canAssign: true }] })), [[false, true], [false, false]]);
    const chosen = list({ selectedId: "d1" });
    assert.deepEqual(radios(chosen), [[true, false], [false, true], [false, true]]);
    assert.ok(getText(chosen).includes("Karim · Selected") && !getText(chosen).includes("Select "));
    // While another page or search loads, the old rows stay but can't be used
    assert.ok(radios(list({ isWaiting: true })).every(([, isDisabled]) => isDisabled));
});

test("a driver whose trip is waiting can be chosen for more, or sent out", () => {
    const waiting = { ...karim, activeOrders: 2, availability: "PREPARING", openTrip: { id: "trip-1", status: "PREPARING" } };
    const show = (locale, more) => intl(locale, h(DriverList, { picker: picker({ drivers: [waiting] }), labelId: "x", ...more }));
    for (const locale of ["en", "ar"]) {
        const { Details, Dispatch } = messages(locale).Admin.Orders;
        const html = show(locale, { onGo() {} });
        assert.deepEqual(radios(html), [[false, false]]);
        assert.ok(getText(html).includes(Details.Actions.drivers.availability.PREPARING), locale);
        assert.deepEqual(buttons(html), [Dispatch.go]);
    }
    // Only where a trip can be sent from
    assert.deepEqual(buttons(show("en")), []);
});

test("loading, empty, nobody free and failed each look different", () => {
    const loading = list({ isLoading: true, drivers: [], pagination: undefined });
    assert.ok(loading.includes("skeleton") && getText(loading) === "");
    const empty = { drivers: [], pagination: pageOf([]).pagination };
    assert.equal(getText(list(empty)), "There are no drivers yet.");
    assert.equal(getText(list({ ...empty, search: "x" })), "No driver matches this search.");
    assert.ok(getText(list({ drivers: [tarek, saif] })).includes("None of the drivers shown can take an order now."));
    assert.ok(!getText(list({})).includes("None of the drivers"));
    // A failed refresh hides the old rows, they could be wrong
    const failed = list({ isError: true });
    assert.deepEqual([radios(failed).length, buttons(failed)], [0, ["Try again"]]);
    assert.ok(getText(failed).includes("couldn't load the drivers"));
});

test("pages are only there when needed, and come from the server", () => {
    assert.deepEqual(buttons(list({})), []);
    const html = list({ pagination: { page: 2, limit: 5, total: 13, totalPages: 3, hasNextPage: true, hasPreviousPage: true } });
    assert.deepEqual(buttons(html), ["Previous", "Page 1", "Page 2", "Page 3", "Next"]);
    assert.ok(getText(html).includes("Page 2 of 3 · 13 results"));
});

test("only a chosen driver from a fresh list can be sent", () => {
    const drivers = [karim, tarek];
    assert.equal(getSelectedDriver(drivers, "d1"), karim);
    // Busy, on another page, or nobody
    for (const id of ["d2", "d9", null]) assert.equal(getSelectedDriver(drivers, id), undefined);
    assert.deepEqual([canConfirmDriver(true, karim), canConfirmDriver(false, karim), canConfirmDriver(true, undefined)], [true, false, false]);
    assert.deepEqual([getDriverCode(7), getDriverCode(1234)], ["DRV-007", "DRV-1234"]);
});

test("the dialog has the right words for each use, and starts with nothing chosen", () => {
    client.setQueryData(options().queryKey, pageOf([karim, tarek]));
    for (const locale of ["en", "ar"]) {
        const texts = messages(locale).Admin.Orders.Details.Actions;
        for (const action of ["assign", "reassign"]) {
            const html = intl(locale, h(QueryClientProvider, { client }, h(AlertDialog, { open: true }, h(DriverDialog, { action, userId: "admin-1", order: order(), onConfirm() {}, onRefresh() {} }))));
            const text = getText(html);
            // An assigned order waits for the trip, one tried again leaves right away
            const notes = action === "assign" ? texts.dialogs.assign : texts.drivers;
            for (const part of [texts.dialogs[action].title, "#1042", texts.drivers.search, notes.noteTitle, notes.note, texts.dialogs[action].confirm, texts.back]) assert.ok(text.includes(part), part);
            const confirm = html.match(/<button[^>]*>(?:(?!<\/button>).)*<\/button>/g).find((button) => getText(button) === texts.dialogs[action].confirm);
            assert.match(confirm, /aria-disabled="true"/);
            assert.match(html, /<input[^>]*value=""/);
        }
    }
});

test("both languages have the same texts", () => {
    const paths = (value, path = "") => (typeof value === "object" ? Object.entries(value).flatMap(([key, inner]) => paths(inner, `${path}.${key}`)) : [path]);
    const [en, ar] = ["en", "ar"].map((locale) => messages(locale).Admin.Orders.Details.Actions);
    assert.deepEqual(paths(en), paths(ar));
});

test("the result names the driver and leads back to the same list", () => {
    for (const [action, title] of [["assign", "Driver assigned"], ["reassign", "The order is on its way again"]]) {
        const html = intl("en", h(AlertDialog, { open: true }, h(OrderActionSuccess, { action, driverName: "سيف هشام", result: { number: 77 }, backHref: "/admin/orders?page=2" })));
        const text = getText(html);
        assert.ok(text.startsWith(title) && text.includes("#77") && text.includes("سيف هشام") && text.includes("Stay on this page"));
        assert.ok(html.includes('href="/admin/orders?page=2"') && !text.includes("Reason"));
    }
});

test("the search, the page and the limit are sent, and each has its own place in the cache", async () => {
    answer = () => Response.json(pageOf([karim]));
    await client.fetchQuery(options());
    await client.fetchQuery(options({ search: "  كريم #1 ", page: 2 }));
    await client.fetchQuery(options({}, "a/../b"));
    assert.deepEqual(requests.map(({ url }) => url), [
        "/api/admin/orders/order-1/driver-options?page=1&limit=5",
        `/api/admin/orders/order-1/driver-options?${new URLSearchParams({ page: 2, limit: 5, search: "كريم #1" })}`,
        "/api/admin/orders/a%2F..%2Fb/driver-options?page=1&limit=5",
    ]);
    assert.deepEqual(options({ search: " x " }).queryKey, options({ search: "x" }).queryKey);
    const places = [options(), options({ search: "x" }), options({ page: 2 }), options({ limit: 9 }), options({}, "order-2"), options({}, "order-1", "admin-2")].map(({ queryKey }) => JSON.stringify(queryKey));
    assert.equal(new Set(places).size, places.length);
    assert.ok(!places.some((place) => place.includes("delivery-options")));
});

test("an older search is stopped and can't replace the newer one", async () => {
    let finishOld;
    answer = ({ url }) => (url.includes("old") ? new Promise((resolve) => (finishOld = resolve)) : Response.json(pageOf([tarek])));
    const { observer, leave } = watch(options({ search: "old" }));
    await wait();
    observer.setOptions(options({ search: "new" }));
    await wait();
    finishOld(Response.json(pageOf([karim])));
    await settle();
    assert.equal(requests[0].signal.aborted, true);
    assert.equal(observer.getCurrentResult().data.data[0].id, "d2");
    leave();
});

test("opening the list again asks for the availability again", async () => {
    answer = () => Response.json(pageOf([requests.length > 1 ? { ...karim, canAssign: false } : karim]));
    for (const canAssign of [true, false]) {
        const { observer, leave } = watch(options());
        await settle();
        assert.equal(observer.getCurrentResult().data.data[0].canAssign, canAssign);
        leave();
    }
    assert.equal(requests.length, 2);
});

test("offline shows the error, it doesn't wait with an old list", async () => {
    onlineManager.setOnline(false);
    client.setQueryData(options().queryKey, pageOf([karim]));
    answer = () => { throw new TypeError("Failed to fetch"); };
    const { observer, leave } = watch(options());
    await settle();
    assert.deepEqual([observer.getCurrentResult().status, observer.getCurrentResult().fetchStatus], ["error", "idle"]);
    leave();
});

test("only the driver, and the failure that was reviewed, are sent", async () => {
    answer = ({ url }) => saved(url.endsWith("/reassign") ? "REASSIGNED" : "ASSIGNED");
    await act(assign);
    await act(reassign);
    assert.deepEqual(requests.map(({ url, method, body }) => [url, method, JSON.parse(body)]), [
        ["/api/admin/orders/order-1/assign", "POST", { driverId: "d1" }],
        ["/api/admin/orders/order-1/reassign", "POST", { driverId: "d1", expectedAttemptId: "t1" }],
    ]);
});

test("assigning blocks every other action on the same order until the new order is here", async () => {
    setOrder({});
    const { leave } = watch({ ...adminOrderDetailsOptions(ids), staleTime: Infinity });
    let finishGet;
    answer = ({ method }) => (method === "POST" ? saved() : new Promise((resolve) => (finishGet = resolve)));
    const pending = (orderId) => client.isMutating({ mutationKey: keys.action("admin-1", orderId) });
    const done = act(assign);
    await wait();
    // The page's buttons all look at this one key
    assert.deepEqual([pending("order-1"), pending("order-2"), client.getQueryData(detailKey).data.status], [1, 0, "IN_PROGRESS"]);
    const html = intl("en", h(QueryClientProvider, { client }, h(NuqsTestingAdapter, {}, h(OrderDetails, { ...ids, timeZone: "UTC", currency: "EGP", canCancel: true }))));
    assert.deepEqual(buttons(html), ["Assign driver", "Cancel order"]);
    for (const button of html.match(/<button.*?<\/button>/g)) assert.match(button, /disabled/);
    finishGet(Response.json({ success: true, data: order({ status: "OUT_FOR_DELIVERY" }) }));
    await done;
    assert.deepEqual([pending("order-1"), client.getQueryData(detailKey).data.status, posts().length], [0, "OUT_FOR_DELIVERY", 1]);
    leave();
});

test("a new assignment makes this admin's lists and all their driver lists old, and nothing else", async () => {
    setOrder({});
    const own = [keys.list("admin-1", filters), options().queryKey, options({ search: "x" }).queryKey, options({}, "order-2").queryKey];
    const others = [keys.detail("admin-1", "order-2"), keys.deliveryOptions("admin-1"), keys.list("admin-2", filters), options({}, "order-1", "admin-2").queryKey];
    for (const key of [...own, ...others]) client.setQueryData(key, pageOf([karim]));
    answer = () => saved();
    await act(assign);
    for (const key of [detailKey, ...own]) assert.equal(client.getQueryState(key).isInvalidated, true, JSON.stringify(key));
    for (const key of others) assert.equal(client.getQueryState(key).isInvalidated, false, JSON.stringify(key));
    assert.equal(requests.length, 1);
});

// Opens the order and the driver list, like the dialog does
const failWith = async (post, get = () => Response.json({ success: true, data: order() }), request = assign) => {
    client.clear();
    setOrder({});
    answer = ({ method, url }) => (method === "POST" ? post() : url.includes("driver-options") ? Response.json(pageOf([tarek])) : get());
    const open = [watch({ ...adminOrderDetailsOptions(ids), staleTime: Infinity }), watch(options())];
    await settle();
    requests = [];
    const error = await act(request).then(() => null, (error) => error);
    await settle();
    open.forEach(({ leave }) => leave());
    const loaded = requests.filter(({ method }) => method === "GET").map(({ url }) => (url.includes("driver-options") ? "drivers" : "order"));
    return { error, problem: error && getOrderActionProblem(error), loaded: [...new Set(loaded)].sort() };
};

test("a conflict is never sent again, and loads the order and the drivers", async () => {
    for (const [code, isAboutDriver] of [
        ["DRIVER_NOT_ELIGIBLE", true], ["DRIVER_UNAVAILABLE", true], ["DRIVER_BUSY", true], ["DELIVERY_ATTEMPT_CHANGED", false],
        ["INVALID_ORDER_TRANSITION", false], ["ORDER_STATE_CONFLICT", false], ["DELIVERY_FAILURE_NOT_FOUND", false], ["DELIVERY_FAILURE_ALREADY_RESOLVED", false],
    ]) {
        const { problem, loaded } = await failWith(() => Response.json({ error: "private", code }, { status: 409 }), undefined, reassign);
        assert.deepEqual([problem, isDriverProblem(problem), posts().length, loaded], [code, isAboutDriver, 1, ["drivers", "order"]]);
        for (const locale of ["en", "ar"]) assert.ok(messages(locale).Admin.Orders.Details.Actions.problems[code]);
    }
});

test("a 404 can be the driver, so the order decides what the page shows", async () => {
    const missing = () => Response.json({ error: "Driver not found" }, { status: 404 });
    const driver = await failWith(missing);
    assert.deepEqual([driver.problem, driver.loaded, posts().length], ["driverMissing", ["drivers", "order"], 1]);
    assert.equal(client.getQueryState(detailKey).status, "success");
    await failWith(missing, missing);
    assert.equal(client.getQueryState(detailKey).error.cause, 404);
    const html = getText(intl("en", h(QueryClientProvider, { client }, h(NuqsTestingAdapter, {}, h(OrderDetails, { ...ids, timeZone: "UTC", currency: "EGP", canCancel: true })))));
    assert.ok(html.includes("Order not found") && !html.includes("Assign driver") && !html.includes("01012345678"));
});

test("a driver list without its order makes the page look at the order again", async () => {
    setOrder({});
    const { leave } = watch({ ...adminOrderDetailsOptions(ids), staleTime: Infinity });
    answer = () => Response.json({ error: "Order not found" }, { status: 404 });
    await client.fetchQuery({ ...options(), retry: false }).catch(() => {});
    await settle();
    assert.equal(client.getQueryState(detailKey).error.cause, 404);
    leave();
});

test("without a clear answer the order is checked first, and nothing is repeated", async () => {
    for (const [post, wanted] of [
        [() => Response.json({}, { status: 500 }), "failed"], [() => new Response("<html>", { status: 502 }), "noAnswer"],
        [() => { throw new TypeError("Failed to fetch"); }, "noAnswer"], [() => new Response("<html>"), "noAnswer"],
    ]) {
        const { problem, loaded } = await failWith(post);
        assert.deepEqual([problem, loaded, posts().length], [wanted, ["drivers", "order"], 1]);
    }
    for (const status of [400, 415]) assert.equal((await failWith(() => Response.json({}, { status }))).problem, "invalid");
});

test("losing access hides the drivers too", async () => {
    for (const status of [401, 403]) {
        const { error } = await failWith(() => Response.json({}, { status }));
        assert.equal(error.cause, status);
        assert.deepEqual([client.getQueryData(options().queryKey), client.getQueryData(detailKey), posts().length], [undefined, undefined, 1]);
    }
    client.clear();
    setOrder({});
    answer = () => Response.json({}, { status: 403 });
    await client.fetchQuery(options()).catch(() => {});
    assert.equal(client.getQueryData(detailKey), undefined);
});

test("a saved assignment is a success even when the refresh fails", async () => {
    const { error } = await failWith(() => saved(), () => Response.json({}, { status: 500 }));
    const { isInvalidated, data } = client.getQueryState(detailKey);
    assert.deepEqual([error, isInvalidated, data.data.status, posts().length], [null, true, "IN_PROGRESS", 1]);
});

test("the real API, from choosing a driver to the new page", async () => {
    // The browser's requests go to the real routes, with a temporary database
    const headers = admin.cookie;
    answer = async ({ url, method, body }) => {
        const { pathname, search } = new URL(url, "http://test");
        const [, orderId, last] = pathname.match(/orders(?:\/([^/]+)(?:\/(.+))?)?$/);
        const { status, data } = method === "POST" ? await orderAction(last, orderId, { headers: { ...headers, "content-type": "application/json" }, text: body })
            : last ? await driverOptions(orderId, search, { headers }) : orderId ? await adminOrderDetails(orderId, { headers }) : await adminOrders(search, { headers });
        return Response.json(data, { status });
    };
    const addDriver = async (name) => {
        const { id } = await signUp({ role: "driver", name, phoneNumber: "01033345678" });
        await prisma.driverProfile.create({ data: { userId: id } });
        return id;
    };
    const show = (real) => intl("en", h(QueryClientProvider, { client }, h(NuqsTestingAdapter, {}, h(OrderDetails, { ...real, timeZone: "UTC", currency: "EGP", canCancel: true, canProcess: true }))));
    const [first, second] = [await addDriver("Karim Hassan"), await addDriver("Saif Hisham")];
    const failure = { create: { attemptNumber: 1, driverId: first, assignedById: admin.id, status: "FAILED", failureReason: "NO_ANSWER" } };

    for (const [action, status, attempts, driverId, name] of [["assign", "IN_PROGRESS", undefined, first, "Karim Hassan"], ["reassign", "FAILED_DELIVERY", failure, second, "Saif Hisham"]]) {
        const { id } = await addOrder(customer.id, { status, ...(attempts && { attempts }) });
        const real = { userId: admin.id, orderId: id };
        const list = driverOptionsOptions({ ...real, query });
        const { leave } = watch({ ...adminOrderDetailsOptions(real), staleTime: Infinity });
        const { data: before } = await client.fetchQuery(adminOrderDetailsOptions(real));
        const find = async () => (await client.fetchQuery(list)).data.find((driver) => driver.id === driverId);
        assert.equal((await find()).canAssign, true);

        const expectedAttemptId = before.deliveryAttempts.at(-1)?.id;
        await act({ action, driverId, ...(expectedAttemptId && { expectedAttemptId }) }, real);
        const html = show(real);
        const text = getText(html);
        const isAssign = action === "assign";
        // A waiting order can leave or be withdrawn. One on the way can only go to another driver
        assert.deepEqual(buttons(html), ["Kitchen ticket", "Cashier receipt", ...(isAssign ? ["Go", "Withdraw assignment"] : ["Change driver"])]);
        const shown = isAssign ? ["Waiting for departure", name, "Driver assigned"] : ["Out for delivery", `Driver: ${name}`, "Driver reassigned"];
        for (const part of [...shown, "01033345678", "By Maryam"]) assert.ok(text.includes(part), part);
        assert.deepEqual([(await find()).availability, (await find()).canAssign], isAssign ? ["PREPARING", true] : ["BUSY", false]);
        leave();

        if (isAssign) {
            const { activeDelivery } = (await client.fetchQuery(adminOrderDetailsOptions(real))).data;
            assert.equal((await dispatch(admin, activeDelivery.trip.id, [activeDelivery.attemptId])).status, 200);
        }

        // Busy once they left, so another order can't have them
        const other = await addOrder(customer.id, { status: "IN_PROGRESS" });
        const error = await act({ action: "assign", driverId }, { ...real, orderId: other.id }).catch((error) => error);
        assert.equal(getOrderActionProblem(error), "DRIVER_BUSY");
    }
});

const replace = { action: "replace-driver", driverId: "d1", expectedAttemptId: "t1" };
const onTheWay = {
    status: "OUT_FOR_DELIVERY",
    deliveryAttempts: [{ id: "t1", attemptNumber: 1, status: "ASSIGNED", driver: { id: "d2", number: 12, name: "Tarek", phone: null }, assignedAt: "2026-06-27T11:41:00.000Z" }],
};

test("changing the driver shows who has the order, and asks for an optional reason", () => {
    client.setQueryData(options().queryKey, pageOf([karim, tarek]));
    for (const locale of ["en", "ar"]) {
        const texts = messages(locale).Admin.Orders.Details.Actions;
        const dialog = texts.dialogs["replace-driver"];
        const html = intl(locale, h(QueryClientProvider, { client }, h(AlertDialog, { open: true }, h(DriverDialog, { action: "replace-driver", userId: "admin-1", order: order(onTheWay), onConfirm() {}, onRefresh() {} }))));
        const text = getText(html);
        for (const part of [dialog.title, "#1042", texts.drivers.currentDriver, "Tarek", "DRV-012", texts.drivers.searchReplacement, texts.optionalReason, dialog.note, dialog.confirm, texts.back, "0/500"]) assert.ok(text.includes(part), part);
        assert.ok(!text.includes(texts.drivers.note));
        assert.match(html, /<textarea[^>]*><\/textarea>/);
        const confirm = html.match(/<button[^>]*>(?:(?!<\/button>).)*<\/button>/g).find((button) => getText(button) === dialog.confirm);
        assert.match(confirm, /aria-disabled="true"/);
    }
});

test("the driver who has the order can't be chosen, whatever the list says", () => {
    const html = intl("en", h(DriverList, { picker: picker({ drivers: [karim, { ...tarek, canAssign: true }] }), labelId: "x", currentDriverId: "d2" }));
    assert.deepEqual(radios(html), [[false, false], [false, true]]);
    assert.ok(getText(html).includes("Current driver"));
});

test("changing the driver sends what was reviewed, and the reason only when there is one", async () => {
    answer = () => saved("REASSIGNED");
    await act(replace);
    await act({ ...replace, reason: "Flat tyre" });
    assert.deepEqual(posts().map(({ url, body }) => [url, JSON.parse(body)]), [
        ["/api/admin/orders/order-1/replace-driver", { driverId: "d1", expectedAttemptId: "t1" }],
        ["/api/admin/orders/order-1/replace-driver", { driverId: "d1", expectedAttemptId: "t1", reason: "Flat tyre" }],
    ]);
    assert.equal(getOrderActionProblem(new Error("x", { cause: 400 })), "invalid");
});

test("a changed driver makes both drivers' pages old, and nothing else of theirs or of others", async () => {
    setOrder(onTheWay);
    const driverKey = (kind, id, ...rest) => ["admin", "admin-1", "drivers", kind, id, ...rest];
    const own = [
        keys.list("admin-1", filters), keys.board("admin-1"), options().queryKey,
        ["admin", "admin-1", "drivers", "list", { page: 2 }],
        driverKey("detail", "d1"), driverKey("detail", "d2"), driverKey("history", "d1", 1), driverKey("history", "d2", 3),
    ];
    const others = [driverKey("detail", "d3"), driverKey("history", "d3", 1), keys.detail("admin-1", "order-2"), ["admin", "admin-2", "drivers", "detail", "d1"]];
    for (const key of [...own, ...others]) client.setQueryData(key, pageOf([karim]));
    answer = () => Response.json({ success: true, data: { id: "order-1", action: "REASSIGNED", previousDriverId: "d2" } });
    await act(replace);
    for (const key of [detailKey, ...own]) assert.equal(client.getQueryState(key).isInvalidated, true, JSON.stringify(key));
    for (const key of others) assert.equal(client.getQueryState(key).isInvalidated, false, JSON.stringify(key));
});

test("assigning, trying again and closing a failure make the right driver pages old", async () => {
    const driverKey = (kind, id, userId = "admin-1") => ["admin", userId, "drivers", kind, id];
    const list = ["admin", "admin-1", "drivers", "list", { page: 2 }];
    const chosen = [list, driverKey("detail", "d1"), [...driverKey("history", "d1"), 1]];
    // Whoever had the failed attempt, and it isn't in the request
    const earlier = [...driverKey("history", "d9"), 1];
    const apart = [driverKey("detail", "d9"), driverKey("detail", "d1", "admin-2"), [...driverKey("history", "d1", "admin-2"), 1]];
    const close = { action: "close-failure", reason: "Gave up" };

    for (const [request, old, fresh] of [
        [assign, chosen, [earlier, ...apart]],
        [reassign, [...chosen, earlier], apart],
        [close, [earlier], [list, driverKey("detail", "d1"), ...apart]],
    ]) {
        client.clear();
        for (const key of [...chosen, earlier, ...apart]) client.setQueryData(key, { data: [] });
        answer = () => saved(request === close ? "FAILURE_CLOSED" : "ASSIGNED");
        await act(request);
        for (const key of old) assert.equal(client.getQueryState(key).isInvalidated, true, `${request.action} ${JSON.stringify(key)}`);
        for (const key of fresh) assert.equal(client.getQueryState(key).isInvalidated, false, `${request.action} ${JSON.stringify(key)}`);
    }
});

test("a lost answer makes every driver page of this admin old, since it may have been saved", async () => {
    const own = [["admin", "admin-1", "drivers", "detail", "d2"], ["admin", "admin-1", "drivers", "list", { page: 1 }], ["admin", "admin-1", "drivers", "history", "d9", 1]];
    const other = ["admin", "admin-2", "drivers", "detail", "d2"];
    for (const key of [...own, other]) client.setQueryData(key, { data: [] });
    answer = () => { throw new TypeError("Failed to fetch"); };
    await assert.rejects(act({ action: "replace-driver", driverId: "d1", expectedAttemptId: "t1" }));
    for (const key of own) assert.equal(client.getQueryState(key).isInvalidated, true, JSON.stringify(key));
    assert.equal(client.getQueryState(other).isInvalidated, false);
});

test("choosing the driver who already has the order keeps the dialog open for another one", async () => {
    const { problem, loaded } = await failWith(() => Response.json({ error: "private", code: "DRIVER_ALREADY_ASSIGNED" }, { status: 409 }), undefined, replace);
    assert.deepEqual([problem, isDriverProblem(problem), loaded], ["DRIVER_ALREADY_ASSIGNED", true, ["drivers", "order"]]);
    for (const locale of ["en", "ar"]) assert.ok(messages(locale).Admin.Orders.Details.Actions.problems[problem]);
});

test("the activity tells a driver change from trying again after a failure", () => {
    const moved = (id, fromStatus) => ({ id, action: "REASSIGNED", fromStatus, toStatus: "OUT_FOR_DELIVERY", reason: null, createdAt: "2026-06-27T12:00:00.000Z", actor: null });
    for (const locale of ["en", "ar"]) {
        const { actions } = messages(locale).Admin.Orders.Details.Activity;
        setOrder({ ...onTheWay, events: [moved("e1", "FAILED_DELIVERY"), moved("e2", "OUT_FOR_DELIVERY")] });
        const text = getText(intl(locale, h(QueryClientProvider, { client }, h(NuqsTestingAdapter, {}, h(OrderDetails, { ...ids, timeZone: "UTC", currency: "EGP", canCancel: true })))));
        assert.ok(text.indexOf(actions.REASSIGNED) >= 0 && text.indexOf(actions.DRIVER_CHANGED) > text.indexOf(actions.REASSIGNED), locale);
    }
});

test("the result of a driver change names the new driver, not the reason", () => {
    const html = intl("en", h(AlertDialog, { open: true }, h(OrderActionSuccess, { action: "replace-driver", driverName: "Saif", result: { number: 77 }, backHref: "/admin/orders" })));
    const text = getText(html);
    assert.ok(text.startsWith("Driver changed") && text.includes("Saif") && !text.includes("Reason"));
});
