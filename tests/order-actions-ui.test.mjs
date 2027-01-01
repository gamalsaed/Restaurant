import assert from "node:assert/strict";
import fs from "node:fs";
import { after, afterEach, before, beforeEach, test } from "node:test";
import { environmentManager, MutationObserver, onlineManager, QueryClient, QueryClientProvider, QueryObserver } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { addOrder, adminOrderDetails, adminOrders, orderAction, prisma, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const page = "app/[locale]/(admin)/admin/orders/[orderId]";
const feature = "features/admin-orders";
const { OrderDetails } = await load(`${page}/_components/order-details.tsx`);
const { OrderActionDialog } = await load(`${page}/_components/order-action-dialog.tsx`);
const { OrderActionSuccess } = await load(`${page}/_components/order-action-success.tsx`);
const { getOrderActions, getReasonProblem, isFinished } = await load(`${page}/_utils/order-actions.utils.ts`);
const { AlertDialog } = await load("components/ui/alert-dialog.tsx");
const { adminOrderActionOptions } = await load(`${feature}/_hooks/use-admin-order-actions.ts`);
const { adminOrderDetailsOptions } = await load(`${feature}/_hooks/use-admin-order-details.ts`);
const { adminOrdersOptions } = await load(`${feature}/_hooks/use-admin-orders.ts`);
const { adminOrdersKeys: keys } = await load(`${feature}/_utils/admin-orders-query.utils.ts`);
const { getOrderActionProblem } = await load(`${feature}/_utils/admin-order-actions.utils.ts`);
const { orderReasonSchema } = await load(`${feature}/_schemas/admin-order-actions.schema.ts`);
const { OrderStatus } = await load("../generated/prisma/enums.ts");
const { zodResolver } = await import("@hookform/resolvers/zod");

const realFetch = globalThis.fetch;
let client, requests, answer, admin, customer, driver;
before(async () => {
    admin = await signUp({ role: "admin", name: "Maryam" });
    customer = await signUp();
    driver = await signUp({ role: "driver", name: "Karim" });
    await prisma.driverProfile.create({ data: { userId: driver.id } });
});
beforeEach(() => {
    environmentManager.setIsServer(() => false);
    client = new QueryClient({ defaultOptions: { queries: { retry: false, retryOnMount: false } } });
    requests = [];
    // No test may reach a real server
    globalThis.fetch = (url, { signal, method = "GET", headers, body } = {}) => {
        const request = { url, method, headers, body };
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

const messages = (locale) => JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)));
const intl = (locale, element) =>
    renderToStaticMarkup(h(NextIntlClientProvider, { locale, messages: messages(locale), timeZone: "UTC" }, element));
const getText = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();

const attempt = (data) => ({
    id: "t1", attemptNumber: 1, status: "ASSIGNED", driver: { id: "d1", number: 1, name: "Karim", phone: null }, assignedAt: "2026-06-27T11:41:00.000Z",
    assignedBy: { id: "a1", name: "Maryam" }, completedAt: null, failureReason: null, failureNote: null, resolution: null, resolutionNote: null,
    resolvedAt: null, resolvedBy: null, ...data,
});
const failure = (resolution = null) => attempt({ status: "FAILED", failureReason: "NO_ANSWER", failureNote: "Two tries", resolution });
const order = (data) => ({
    id: "order-1", number: 1042, status: "PENDING", createdAt: "2026-06-27T11:26:00.000Z", updatedAt: "2026-06-27T11:26:00.000Z", deliveredAt: null,
    customer: { name: "نور", phone: "01012345678" }, deliveryAddress: null, items: [], subtotal: "130.00", couponCode: null, discount: "0.00", deliveryFee: "34.00", total: "164.00",
    paymentMethod: "CASH_ON_DELIVERY", paymentStatus: "UNPAID", driver: null, deliveryAttempts: [], events: [], ...data,
});
const ids = { userId: "admin-1", orderId: "order-1" };
const detailKey = keys.detail("admin-1", "order-1");
const filters = { page: 1, limit: 10, sort: "desc", sortBy: "createdAt" };
const setOrder = (data) => client.setQueryData(detailKey, { success: true, data: order(data) });
const show = (data, { locale = "en", searchParams = "" } = {}) => {
    setOrder(data);
    return intl(locale, h(QueryClientProvider, { client }, h(NuqsTestingAdapter, { searchParams },
        h(OrderDetails, { ...ids, timeZone: "Africa/Cairo", currency: "EGP", canCancel: true }))));
};
const buttons = (html) => (html.match(/<button.*?<\/button>/g) ?? []).map(getText);

// What a page that shows the order does, without a browser
const watch = (options) => new QueryObserver(client, { ...options, retry: false }).subscribe(() => {});
const act = (request, options = ids) => new MutationObserver(client, adminOrderActionOptions(client, options)).mutate(request);
const saved = (action, status) => Response.json({ success: true, data: { id: "order-1", number: 1042, status, action, eventId: "e1", updatedAt: "2026-06-27T12:00:00.000Z" } });
const posts = () => requests.filter(({ method }) => method === "POST");
const gets = () => requests.filter(({ method }) => method === "GET");
const reject = { action: "reject", reason: "Out of stock" };

test("each status shows only the actions that make sense", () => {
    const cases = {
        PENDING: ["accept", "reject"], IN_PROGRESS: ["assign", "cancel"], OUT_FOR_DELIVERY: [], DELIVERED: [], FAILED_DELIVERY: [], REJECTED: [], CANCELLED: [],
    };
    assert.deepEqual(Object.keys(cases).sort(), Object.values(OrderStatus).sort());
    for (const [status, actions] of Object.entries(cases)) {
        assert.deepEqual(getOrderActions(order({ status })), actions, status);
        // A driver has the order. Only one on the way can be given to someone else
        const withDriver = status === "OUT_FOR_DELIVERY" ? ["replace-driver"] : [];
        assert.deepEqual(getOrderActions(order({ status, deliveryAttempts: [attempt()] })), withDriver, status);
        assert.equal(isFinished(order({ status })), ["DELIVERED", "REJECTED", "CANCELLED"].includes(status), status);
    }
    const failed = (...deliveryAttempts) => order({ status: "FAILED_DELIVERY", deliveryAttempts });
    assert.deepEqual(getOrderActions(failed(failure())), ["reassign", "close-failure"]);
    assert.deepEqual(getOrderActions(failed(failure("REASSIGNED"), failure())), ["reassign", "close-failure"]);
    for (const attempts of [[failure("CLOSED")], [failure("REASSIGNED")], [failure(), attempt()], [failure(), attempt({ status: "CANCELLED" })], []]) {
        assert.deepEqual(getOrderActions(failed(...attempts)), []);
    }
    assert.ok(isFinished(failed(failure("CLOSED"))) && !isFinished(failed(failure())));
    const onTheWay = (...deliveryAttempts) => getOrderActions(order({ status: "OUT_FOR_DELIVERY", deliveryAttempts }));
    assert.deepEqual(onTheWay(failure("REASSIGNED"), attempt({ id: "t2" })), ["replace-driver"]);
    // Saved data the API would refuse
    assert.deepEqual(onTheWay(attempt(), attempt({ id: "t2" })), []);
    assert.deepEqual(onTheWay(attempt(), attempt({ id: "t2", status: "CANCELLED" })), []);
});

test("without the permission to cancel, the other actions stay", () => {
    const actions = (data) => getOrderActions(order(data), false);
    assert.deepEqual(actions({ status: "PENDING" }), ["accept", "reject"]);
    assert.deepEqual(actions({ status: "IN_PROGRESS" }), ["assign"]);
    assert.deepEqual(actions({ status: "OUT_FOR_DELIVERY", deliveryAttempts: [attempt()] }), ["replace-driver"]);
    assert.deepEqual(actions({ status: "FAILED_DELIVERY", deliveryAttempts: [failure()] }), ["reassign"]);
});

test("the page shows those buttons in both languages, and the way back when it's over", () => {
    for (const [locale, accept, no, assign, cancel, reassign, close] of [
        ["en", "Accept order", "Reject order", "Assign driver", "Cancel order", "Reassign driver", "Close failure"],
        ["ar", "قبول الطلب", "رفض الطلب", "تعيين مندوب", "إلغاء الطلب", "إعادة تعيين مندوب", "إغلاق الحالة"],
    ]) {
        const { kitchen, cashier } = messages(locale).Admin.Tools;
        assert.deepEqual(buttons(show({}, { locale })), [kitchen, cashier, accept, no]);
        assert.deepEqual(buttons(show({ status: "IN_PROGRESS" }, { locale })), [kitchen, cashier, assign, cancel]);
        assert.deepEqual(buttons(show({ status: "FAILED_DELIVERY", deliveryAttempts: [failure()] }, { locale })), [kitchen, cashier, reassign, close]);
    }
    const query = "?status=PENDING&page=2";
    for (const data of [{ status: "DELIVERED" }, { status: "REJECTED" }, { status: "CANCELLED" }, { status: "FAILED_DELIVERY", deliveryAttempts: [failure("CLOSED")] }]) {
        const html = show(data, { searchParams: query });
        assert.deepEqual(buttons(html), ["Kitchen ticket", "Cashier receipt"]);
        assert.match(html, /<a href="\/admin\/orders\?[^"]*status=PENDING[^"]*"[^>]*>(?:(?!<\/a>).)*View orders/);
        // It's already saved, nobody did it just now
        assert.ok(!html.includes("Stay on this page"));
    }
    const onTheWay = show({ status: "OUT_FOR_DELIVERY", deliveryAttempts: [attempt()] });
    assert.deepEqual(buttons(onTheWay), ["Kitchen ticket", "Cashier receipt", "Change driver"]);
    assert.ok(!onTheWay.includes("View orders"));
    assert.deepEqual(buttons(show({ status: "OUT_FOR_DELIVERY", deliveryAttempts: [attempt()] }, { locale: "ar" })), [messages("ar").Admin.Tools.kitchen, messages("ar").Admin.Tools.cashier, "تغيير المندوب"]);
});

test("the dialog has its own words for each action, and starts empty", () => {
    const { Actions } = messages("en").Admin.Orders.Details;
    for (const locale of ["en", "ar"]) {
        const texts = messages(locale).Admin.Orders.Details.Actions;
        for (const action of ["reject", "cancel", "close-failure"]) {
            const html = intl(locale, h(AlertDialog, { open: true }, h(OrderActionDialog, { action, order: order({ deliveryAttempts: [failure()] }), onConfirm() {}, onRefresh() {} })));
            const text = getText(html);
            for (const part of [texts.dialogs[action].title, "#1042", texts.dialogs[action].warning, texts.reason, texts.dialogs[action].confirm, texts.back, "0/500"]) assert.ok(text.includes(part), part);
            assert.match(html, /<textarea[^>]*><\/textarea>/);
            assert.match(html, /<label[^>]*for="action-reason"/);
            // The driver's reason is there to help, but only where it matters
            assert.equal(text.includes("Two tries"), action === "close-failure");
        }
    }
    assert.notEqual(Actions.dialogs.reject.confirm, Actions.dialogs.cancel.confirm);
});

test("the result shows the real order, the reason and the list the admin came from", () => {
    for (const action of ["reject", "cancel", "close-failure"]) {
        const props = { action, reason: "نفاد الصنف", result: { number: 77 }, backHref: "/admin/orders?page=2" };
        const html = intl("en", h(AlertDialog, { open: true }, h(OrderActionSuccess, props)));
        assert.ok(html.includes('href="/admin/orders?page=2"') && getText(html).includes("#77") && html.includes("نفاد الصنف"));
        assert.ok(!html.includes("couldn&#x27;t refresh"));
        assert.ok(intl("en", h(AlertDialog, { open: true }, h(OrderActionSuccess, { ...props, isOutdated: true }))).includes("was saved, but we couldn&#x27;t refresh"));
    }
});

test("the reason follows the API's own rules", async () => {
    const check = async (reason) => {
        const { errors, values } = await zodResolver(orderReasonSchema)({ reason }, undefined, { fields: {}, shouldUseNativeValidation: false });
        return errors.reason ? getReasonProblem(errors.reason.type) : values.reason;
    };
    for (const reason of ["", "   ", "\n\t"]) assert.equal(await check(reason), "required");
    for (const reason of ["نفاد الصنف", "Out of stock", "a".repeat(500)]) assert.equal(await check(`  ${reason} `), reason);
    assert.equal(await check("a".repeat(501)), "tooLong");
    assert.equal(await check("a\0b"), "invalid");
});

test("each action has its own address and sends nothing but the reason", async () => {
    answer = ({ method }) => (method === "POST" ? saved("ACCEPTED", "IN_PROGRESS") : Response.json({ success: true, data: order() }));
    for (const [request, body] of [
        [{ action: "accept" }, {}], [reject, { reason: "Out of stock" }], [{ action: "cancel", reason: "ألغى العميل" }, { reason: "ألغى العميل" }], [{ action: "close-failure", reason: "x" }, { reason: "x" }],
    ]) {
        requests = [];
        await act(request);
        assert.deepEqual(requests.map(({ url, method }) => [url, method]), [[`/api/admin/orders/order-1/${request.action}`, "POST"]]);
        assert.deepEqual(JSON.parse(requests[0].body), body);
        assert.deepEqual(requests[0].headers, { "Content-Type": "application/json" });
    }
    requests = [];
    await act({ action: "accept" }, { ...ids, orderId: "a/../b" });
    assert.equal(requests[0].url, "/api/admin/orders/a%2F..%2Fb/accept");
});

test("a saved action stays pending until the new order is here, and changes nothing early", async () => {
    setOrder({});
    const leave = watch({ ...adminOrderDetailsOptions(ids), staleTime: Infinity });
    let finishPost, finishGet;
    answer = ({ method }) => new Promise((resolve) => (method === "POST" ? (finishPost = resolve) : (finishGet = resolve)));
    const status = () => client.getQueryData(detailKey).data.status;
    const pending = () => client.isMutating({ mutationKey: keys.action("admin-1", "order-1") });
    const done = act({ action: "accept" });
    assert.equal(pending(), 1);
    await new Promise((resolve) => setTimeout(resolve, 5));
    assert.deepEqual([status(), gets().length], ["PENDING", 0]);
    finishPost(saved("ACCEPTED", "IN_PROGRESS"));
    await new Promise((resolve) => setTimeout(resolve, 5));
    assert.deepEqual([status(), gets().length, pending(), client.getQueryState(detailKey).isInvalidated], ["PENDING", 1, 1, true]);
    finishGet(Response.json({ success: true, data: order({ status: "IN_PROGRESS" }) }));
    await done;
    assert.deepEqual([status(), pending(), client.getQueryState(detailKey).isInvalidated, requests.length], ["IN_PROGRESS", 0, false, 2]);
    leave();
});

test("an older answer can't bring the old status back", async () => {
    setOrder({});
    const leave = watch({ ...adminOrderDetailsOptions(ids), staleTime: 0 });
    let finishOld;
    let count = 0;
    answer = ({ method }) => {
        if (method === "POST") return saved("ACCEPTED", "IN_PROGRESS");
        if (count++ === 0) return new Promise((resolve) => (finishOld = resolve));
        return Response.json({ success: true, data: order({ status: "IN_PROGRESS" }) });
    };
    await new Promise((resolve) => setTimeout(resolve, 5));
    await act({ action: "accept" });
    finishOld(Response.json({ success: true, data: order() }));
    await new Promise((resolve) => setTimeout(resolve, 5));
    assert.equal(client.getQueryData(detailKey).data.status, "IN_PROGRESS");
    leave();
});

test("only this order and this admin's lists get old", async () => {
    setOrder({});
    const own = [filters, { ...filters, page: 2 }, { ...filters, status: "PENDING" }].map((query) => keys.list("admin-1", query));
    const others = [keys.detail("admin-1", "order-2"), keys.deliveryOptions("admin-1"), keys.detail("admin-2", "order-1"), keys.list("admin-2", filters), ["notifications", "customer", "admin-1"]];
    for (const key of [...own, ...others]) client.setQueryData(key, "x");
    answer = () => saved("REJECTED", "REJECTED");
    await act(reject);
    for (const key of [detailKey, ...own]) assert.equal(client.getQueryState(key).isInvalidated, true);
    for (const key of others) assert.equal(client.getQueryState(key).isInvalidated, false);
    // Nothing is on the screen, so nothing loads
    assert.equal(gets().length, 0);
    // An open list does load again
    client.setQueryData(own[0], "x");
    const leave = watch({ ...adminOrdersOptions({ userId: "admin-1", filters }), staleTime: Infinity });
    await act(reject);
    assert.equal(gets().length, 1);
    leave();
});

const failWith = async (post, request = reject) => {
    setOrder({});
    for (const user of ["admin-1", "admin-2"]) client.setQueryData(keys.list(user, filters), "list");
    const leave = watch({ ...adminOrderDetailsOptions(ids), staleTime: Infinity });
    answer = ({ method }) => (method === "POST" ? post() : Response.json({ success: true, data: order({ status: "IN_PROGRESS" }) }));
    requests = [];
    const error = await act(request).then(() => null, (error) => error);
    leave();
    return error;
};

test("a conflict is never sent again, and loads the real order", async () => {
    for (const code of ["INVALID_ORDER_TRANSITION", "ORDER_STATE_CONFLICT", "DELIVERY_FAILURE_NOT_FOUND", "DELIVERY_FAILURE_ALREADY_RESOLVED"]) {
        const error = await failWith(() => Response.json({ error: "private", code }, { status: 409 }));
        assert.equal(getOrderActionProblem(error), code);
        assert.deepEqual([posts().length, gets().length], [1, 1]);
        assert.equal(client.getQueryData(detailKey).data.status, "IN_PROGRESS");
        assert.equal(client.getQueryState(keys.list("admin-1", filters)).isInvalidated, true);
        for (const locale of ["en", "ar"]) assert.ok(messages(locale).Admin.Orders.Details.Actions.problems[code]);
    }
    for (const body of [{}, { code: "SOMETHING_NEW" }, { code: "toString" }]) {
        assert.equal(getOrderActionProblem(await failWith(() => Response.json(body, { status: 409 }))), "ORDER_STATE_CONFLICT");
    }
});

test("without a clear answer the order is checked, and the action isn't repeated", async () => {
    for (const [post, problem] of [
        [() => Response.json({ error: "Something went wrong" }, { status: 500 }), "failed"],
        [() => new Response("<html>", { status: 502 }), "noAnswer"],
        [() => { throw new TypeError("Failed to fetch"); }, "noAnswer"],
        // It said OK, but this isn't our API talking
        [() => new Response("<html>"), "noAnswer"],
        [() => Response.json(null), "noAnswer"],
        [() => Response.json({}), "noAnswer"],
    ]) {
        const error = await failWith(post);
        assert.equal(getOrderActionProblem(error), problem);
        assert.deepEqual([posts().length, gets().length], [1, 1]);
        assert.equal(client.getQueryState(detailKey).isInvalidated, false);
    }
});

test("refused input changes nothing and loads nothing", async () => {
    for (const status of [400, 415]) {
        assert.equal(getOrderActionProblem(await failWith(() => Response.json({ error: "Invalid data" }, { status }))), "invalid");
        assert.deepEqual([posts().length, gets().length, client.getQueryData(detailKey).data.status], [1, 0, "PENDING"]);
    }
});

test("losing access hides everything this admin loaded, and nobody else's", async () => {
    for (const status of [401, 403]) {
        const error = await failWith(() => Response.json({ error: "x" }, { status }));
        assert.equal(error.cause, status);
        assert.deepEqual([posts().length, gets().length], [1, 0]);
        assert.deepEqual([client.getQueryData(detailKey), client.getQueryData(keys.list("admin-1", filters))], [undefined, undefined]);
        assert.equal(client.getQueryState(detailKey).error.cause, status);
        assert.equal(client.getQueryData(keys.list("admin-2", filters)), "list");
    }
});

test("an order that is gone leaves the page", async () => {
    await failWith(() => Response.json({ error: "Order not found" }, { status: 404 }));
    const { data, error } = client.getQueryState(detailKey);
    assert.deepEqual([data, error.cause, gets().length], [undefined, 404, 0]);
    assert.equal(client.getQueryState(keys.list("admin-1", filters)).isInvalidated, true);
    const html = getText(intl("en", h(QueryClientProvider, { client }, h(NuqsTestingAdapter, {}, h(OrderDetails, { ...ids, timeZone: "UTC", currency: "EGP", canCancel: true })))));
    assert.ok(html.includes("Order not found") && !html.includes("Reject order") && !html.includes("01012345678"));
});

test("a saved action is a success even when the refresh fails", async () => {
    setOrder({});
    const leave = watch({ ...adminOrderDetailsOptions(ids), staleTime: Infinity });
    answer = ({ method }) => (method === "POST" ? saved("REJECTED", "REJECTED") : Response.json({}, { status: 500 }));
    assert.equal((await act(reject)).action, "REJECTED");
    const { isInvalidated, data } = client.getQueryState(detailKey);
    // Still marked as old, so its buttons stay off
    assert.deepEqual([isInvalidated, data.data.status, posts().length], [true, "PENDING", 1]);
    leave();
});

test("offline fails right away and is not sent later", async () => {
    onlineManager.setOnline(false);
    const error = await failWith(() => { throw new TypeError("Failed to fetch"); });
    assert.equal(getOrderActionProblem(error), "noAnswer");
    assert.equal(client.getQueryState(detailKey).isInvalidated, true);
    onlineManager.setOnline(true);
    await client.resumePausedMutations();
    assert.equal(posts().length, 1);
});

test("the real API, from the button's request to the new page", async () => {
    // The browser's requests go to the real routes, with a temporary database
    const headers = admin.cookie;
    answer = async ({ url, method, body }) => {
        const path = new URL(url, "http://test");
        const [, orderId, action] = path.pathname.match(/orders(?:\/([^/]+)(?:\/(.+))?)?$/);
        const { status, data } = method === "POST"
            ? await orderAction(action, orderId, { headers: { ...headers, "content-type": "application/json" }, text: body })
            : orderId ? await adminOrderDetails(orderId, { headers }) : await adminOrders(path.search, { headers });
        return Response.json(data, { status });
    };
    const failed = { create: { attemptNumber: 1, driverId: driver.id, assignedById: admin.id, status: "FAILED", failureReason: "NO_ANSWER" } };
    for (const [action, from, to, event, type, left] of [
        ["accept", "PENDING", "IN_PROGRESS", "ACCEPTED", "ORDER_ACCEPTED", ["Assign driver", "Cancel order"]],
        ["reject", "PENDING", "REJECTED", "REJECTED", "ORDER_REJECTED", []],
        ["cancel", "IN_PROGRESS", "CANCELLED", "CANCELLED", "ORDER_CANCELLED", []],
        ["close-failure", "FAILED_DELIVERY", "FAILED_DELIVERY", "FAILURE_CLOSED", "DELIVERY_REVIEW_CLOSED", []],
    ]) {
        const { id, number } = await addOrder(customer.id, { status: from, ...(from === "FAILED_DELIVERY" && { attempts: failed }) });
        const real = { userId: admin.id, orderId: id };
        const listFilters = { ...filters, status: to, search: `#${number}` };
        const leave = [watch({ ...adminOrderDetailsOptions(real), staleTime: Infinity }), watch({ ...adminOrdersOptions({ userId: admin.id, filters: listFilters }), staleTime: Infinity })];
        await client.fetchQuery(adminOrderDetailsOptions(real));
        const reason = action === "accept" ? {} : { reason: "نفاد الصنف" };
        await act({ action, ...reason }, real);

        const { data } = client.getQueryData(keys.detail(admin.id, id));
        assert.deepEqual([data.status, data.events.map(({ action, reason }) => [action, reason])], [to, [[event, reason.reason ?? null]]]);
        assert.deepEqual(client.getQueryData(keys.list(admin.id, listFilters)).data.map((row) => [row.id, row.status]), [[id, to]]);
        const html = intl("en", h(QueryClientProvider, { client }, h(NuqsTestingAdapter, {}, h(OrderDetails, { ...real, timeZone: "UTC", currency: "EGP", canCancel: true }))));
        assert.deepEqual(buttons(html), ["Kitchen ticket", "Cashier receipt", ...left]);
        assert.ok(getText(html).includes("By Maryam"));
        assert.deepEqual((await prisma.notification.findMany({ where: { event: { orderId: id } } })).map((row) => [row.type, row.recipientId]), type ? [[type, customer.id]] : []);

        // The same action again, as from a second admin's old page
        const error = await act({ action, ...reason }, real).catch((error) => error);
        assert.equal(getOrderActionProblem(error), action === "close-failure" ? "DELIVERY_FAILURE_ALREADY_RESOLVED" : "INVALID_ORDER_TRANSITION");
        assert.equal(await prisma.orderEvent.count({ where: { orderId: id } }), 1);
        leave.forEach((stopWatching) => stopWatching());
    }
});
