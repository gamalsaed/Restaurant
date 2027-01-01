import assert from "node:assert/strict";
import fs from "node:fs";
import { after, afterEach, before, beforeEach, test } from "node:test";
import { environmentManager, MutationObserver, QueryClient, QueryClientProvider, QueryObserver } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { createElement as h, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { addOrder, adminOrderDetails, adminOrders, orderAction, prisma, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";
import { dispatch } from "./trip.helpers.mjs";

const board = "app/[locale]/(admin)/admin";
const feature = "features/admin-orders";
const { getBoardTransition, getBoardDrop, getBoardChange, getDropEnd } = await load(`${board}/_utils/board-transitions.utils.ts`);
const { groupByStatus } = await load(`${board}/_utils/operations-board.utils.ts`);
const { useBoardDnd } = await load(`${board}/_hooks/use-board-dnd.ts`);
const { useBoardAction } = await load(`${board}/_hooks/use-board-action.ts`);
const { AcceptOrderDialog } = await load(`${board}/_components/accept-order-dialog.tsx`);
const { AlertDialog } = await load("components/ui/alert-dialog.tsx");
const { boardOrdersOptions } = await load(`${feature}/_hooks/use-admin-orders.ts`);
const { adminOrderDetailsOptions } = await load(`${feature}/_hooks/use-admin-order-details.ts`);
const { adminOrderActionOptions, useAdminOrderActions } = await load(`${feature}/_hooks/use-admin-order-actions.ts`);
const { adminOrdersKeys: keys } = await load(`${feature}/_utils/admin-orders-query.utils.ts`);
const { getOrderActionProblem, OrderActionError } = await load(`${feature}/_utils/admin-order-actions.utils.ts`);
const { fetchBoardOrders } = await load(`${feature}/_services/admin-orders-client.service.ts`);
const { OrderStatus } = await load("../generated/prisma/enums.ts");

// dnd-kit's events say if a keyboard or a pointer started the drag, Node has no such class
globalThis.KeyboardEvent ??= class KeyboardEvent extends Event {};

const realFetch = globalThis.fetch;
let client, requests, answer, admin, colleague, customer;
before(async () => {
    admin = await signUp({ role: "admin", name: "Maryam" });
    colleague = await signUp({ role: "admin", name: "Salma" });
    customer = await signUp();
});
beforeEach(() => {
    environmentManager.setIsServer(() => false);
    // No clean up timers, so the file ends when the tests do
    client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { gcTime: Infinity } } });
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
afterEach(() => client.clear());
after(() => {
    globalThis.fetch = realFetch;
    return stop(prisma);
});

const wait = (ms = 5) => new Promise((resolve) => setTimeout(resolve, ms));
const posts = () => requests.filter(({ method }) => method === "POST");
const messages = (locale) => JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)));
const intl = (locale, element) =>
    renderToStaticMarkup(h(NextIntlClientProvider, { locale, messages: messages(locale), timeZone: "UTC" }, element));
const getText = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();

const item = (data) => ({
    id: "order-1", number: 1042, status: "PENDING", customerName: "نور", customerPhone: "01012345678", total: "164.00",
    paymentMethod: "CASH_ON_DELIVERY", paymentStatus: "UNPAID", deliveryAddress: null, driver: null, createdAt: "2026-06-27T11:26:00.000Z", ...data,
});
const attempt = (data) => ({ id: "t1", attemptNumber: 1, status: "FAILED", resolution: null, ...data });
const details = (data) => ({ id: "order-1", number: 1042, status: "PENDING", customer: { name: "نور" }, deliveryAttempts: [], events: [], ...data });
const ids = { userId: "admin-1", orderId: "order-1" };
const boardKey = keys.board("admin-1");
const dropOf = (status) => getBoardDrop(item({ status }), getBoardTransition(status).to);
// An open dialog of an accept that was checked and can still be confirmed
const state = (changes) => ({
    drop: dropOf("PENDING"), orders: [item()], order: details(), reviewed: {}, detailsError: null, actionError: null,
    request: undefined, isPending: false, isSaved: false, isOutdated: false, ...changes,
});
const failedOrder = (...deliveryAttempts) => details({ status: "FAILED_DELIVERY", deliveryAttempts });
const failedState = (changes) => state({
    drop: dropOf("FAILED_DELIVERY"), orders: [item({ status: "FAILED_DELIVERY" })], order: failedOrder(attempt()), reviewed: { attemptId: "t1" }, ...changes,
});

const allowed = { PENDING: ["IN_PROGRESS", "accept"], IN_PROGRESS: ["OUT_FOR_DELIVERY", "assign"], FAILED_DELIVERY: ["OUT_FOR_DELIVERY", "reassign"] };

test("only the three moves the API allows can be dropped, finished orders not at all", () => {
    const targets = [...Object.values(OrderStatus), "order-2", undefined];
    for (const status of Object.values(OrderStatus)) {
        const [to, action] = allowed[status] ?? [];
        assert.deepEqual(getBoardTransition(status), to && { to, action }, status);
        for (const target of targets) {
            const expected = to && target === to ? { orderId: "order-1", from: status, to, action } : undefined;
            assert.deepEqual(getBoardDrop(item({ status }), target), expected, `${status} on ${target}`);
        }
    }
});

// Plays a drag through the real hook. The server renderer draws the component again after
// each step, so every step sees what the one before did
function drag(getProps, steps) {
    let latest;
    let step = 0;
    function Board() {
        const [, setTurn] = useState(0);
        latest = useBoardDnd(getProps());
        if (step < steps.length) {
            steps[step++](latest);
            setTurn(step);
        }
        return null;
    }
    renderToStaticMarkup(h(Board));
    return latest;
}
const keyboard = () => new KeyboardEvent("keydown");
const pickUp = (id = "order-1", activatorEvent = keyboard()) => (hook) => hook.contextProps.onDragStart({ active: { id }, activatorEvent });
const release = (over) => (hook) => hook.contextProps.onDragEnd({ over: over && { id: over } });
const cancel = (hook) => hook.contextProps.onDragCancel();

test("a drop asks once, a cancelled drag or a wrong place asks for nothing", () => {
    const drops = [];
    const props = () => ({ orders: [item()], isError: false, onOrderDrop: (drop) => drops.push(drop) });
    for (const end of [cancel, release(null), release("PENDING"), release("DELIVERED"), release("OUT_FOR_DELIVERY")]) {
        const hook = drag(props, [pickUp(), end]);
        assert.equal(hook.dragged, undefined);
    }
    assert.deepEqual(drops, []);

    drag(props, [pickUp(), release("IN_PROGRESS")]);
    assert.deepEqual(drops, [{ orderId: "order-1", from: "PENDING", to: "IN_PROGRESS", action: "accept" }]);
});

test("refreshes don't move the board while a card is held, and show right after", () => {
    for (const end of [release("IN_PROGRESS"), cancel]) {
        const held = [item()];
        const newer = [item({ status: "IN_PROGRESS" }), item({ id: "order-2" })];
        let props = { orders: held, isError: false, onOrderDrop() {} };
        const hook = drag(() => props, [
            pickUp(),
            () => (props = { ...props, orders: newer, isError: true }),
            (hook) => {
                assert.equal(hook.visibleOrders, held);
                assert.equal(hook.visibleError, false);
                end(hook);
            },
        ]);
        assert.equal(hook.visibleOrders, newer);
        assert.equal(hook.visibleError, true);
        assert.equal(hook.dragged, undefined);
    }
});

test("the click that ends a pointer drag doesn't open the order", () => {
    const page = new EventTarget();
    let isLink = true;
    page.closest = () => (isLink ? {} : null);
    globalThis.window = page;
    const isBlocked = () => {
        const click = new Event("click", { cancelable: true });
        page.dispatchEvent(click);
        return click.defaultPrevented;
    };
    try {
        drag(() => ({ orders: [item()], isError: false, onOrderDrop() {} }), [pickUp("order-1", new Event("mousedown")), cancel]);
        assert.equal(isBlocked(), true);
        // Buttons keep working
        isLink = false;
        assert.equal(isBlocked(), false);
        // The next press is a new click
        isLink = true;
        page.dispatchEvent(new Event("pointerdown"));
        assert.equal(isBlocked(), false);
    } finally {
        delete globalThis.window;
    }
});

test("the board tells a missing order from a failed or empty load", () => {
    const drop = dropOf("PENDING");
    assert.equal(getBoardChange([item()], drop), undefined);
    assert.equal(getBoardChange([item({ status: "IN_PROGRESS" })], drop), "changed");
    assert.equal(getBoardChange([item({ id: "order-2" })], drop), "left");
    assert.equal(getBoardChange([], drop), "left");
    // Nothing loaded, so nothing is known about the order
    assert.equal(getBoardChange(undefined, drop), undefined);
    assert.equal(getDropEnd(state({ orders: undefined })), undefined);
});

test("an order that left the board can't be confirmed, checked or not", () => {
    assert.equal(getDropEnd(state()), undefined);
    for (const changes of [{}, { order: undefined, reviewed: undefined }]) {
        assert.equal(getDropEnd(state({ orders: [], ...changes })), "left");
    }
    // Also after a driver was refused, nothing was saved
    const busy = new OrderActionError(409, "DRIVER_BUSY");
    assert.equal(getDropEnd(state({ orders: [], actionError: busy, request: "assign" })), "left");
    // Without an answer we don't say that nothing happened
    const lost = new OrderActionError(undefined);
    assert.equal(getDropEnd(state({ orders: [], actionError: lost, request: "accept" })), "changed");
    assert.equal(getDropEnd(state({ orders: [], actionError: lost, request: "accept", isOutdated: true })), "unknown");
});

test("a request on its way, or already saved, is not interrupted", () => {
    for (const changes of [{ isPending: true }, { isSaved: true }]) {
        assert.equal(getDropEnd(state({ orders: [], order: details({ status: "IN_PROGRESS" }), ...changes })), undefined);
    }
});

test("the latest status and delivery attempt decide, not what the dialog opened with", () => {
    assert.equal(getDropEnd(failedState()), undefined);
    assert.equal(getDropEnd(state({ orders: [item({ status: "IN_PROGRESS" })] })), "changed");
    assert.equal(getDropEnd(state({ order: details({ status: "REJECTED" }) })), "changed");
    assert.equal(getDropEnd(failedState({ order: failedOrder(attempt({ resolution: "CLOSED" })) })), "DELIVERY_FAILURE_ALREADY_RESOLVED");
    assert.equal(getDropEnd(failedState({ order: failedOrder(attempt({ resolution: "REASSIGNED" })) })), "changed");
    assert.equal(getDropEnd(failedState({ order: failedOrder(attempt(), attempt({ id: "t2", status: "ASSIGNED" })) })), "changed");
    // Failed again since, so this is not the failure the admin saw
    assert.equal(getDropEnd(failedState({ order: failedOrder(attempt({ resolution: "REASSIGNED" }), attempt({ id: "t2" })) })), "changed");
});

test("errors close the dialog only when choosing again can't help", () => {
    const end = (status, code, changes) => getDropEnd(state({ actionError: new OrderActionError(status, code), request: "assign", ...changes }));
    for (const code of ["INVALID_ORDER_TRANSITION", "ORDER_STATE_CONFLICT", "DELIVERY_ATTEMPT_CHANGED", "DELIVERY_FAILURE_ALREADY_RESOLVED"]) {
        assert.equal(end(409, code), code);
    }
    for (const code of ["DRIVER_BUSY", "DRIVER_UNAVAILABLE", "DRIVER_NOT_ELIGIBLE"]) assert.equal(end(409, code), undefined);
    for (const status of [500, undefined, 400]) assert.equal(end(status), undefined);
    for (const status of [401, 403]) {
        assert.equal(end(status, undefined, { orders: undefined }), "noAccess");
        assert.equal(getDropEnd(state({ orders: undefined, order: undefined, detailsError: new Error("", { cause: status }) })), "noAccess");
    }
    assert.equal(getDropEnd(state({ order: undefined, detailsError: new Error("", { cause: 404 }) })), "changed");
    // A check that failed for another reason can be tried again
    assert.equal(getDropEnd(state({ order: undefined, reviewed: undefined, detailsError: new TypeError() })), undefined);
});

// Draws a component once, to call what its hooks give back
function callHook(use) {
    let value;
    function Probe() {
        value = use();
        return null;
    }
    intl("en", h(QueryClientProvider, { client }, h(Probe)));
    return value;
}

test("a double click sends one request, and a failed one is not sent again", async () => {
    answer = () => Response.json({}, { status: 500 });
    const actions = callHook(() => useAdminOrderActions(ids));
    actions.run({ action: "accept" });
    actions.run({ action: "accept" });
    // Another view of the same order, like its details page
    callHook(() => useAdminOrderActions(ids)).run({ action: "accept" });
    await wait(30);
    assert.equal(posts().length, 1);
});

test("a dropped card can't be confirmed before its details were checked", async () => {
    client.setQueryData(keys.detail("admin-1", "order-1"), { success: true, data: details() });
    answer = () => new Promise(() => {});
    const dialog = callHook(() => useBoardAction({ userId: "admin-1", drop: dropOf("PENDING"), orders: [item()] }));
    assert.equal(dialog.isOpen, true);
    // The saved copy is not enough
    assert.equal(dialog.order, undefined);
    dialog.accept();
    dialog.confirmDriver("d1");
    await wait();
    assert.equal(posts().length, 0);
});

test("the accept dialog asks in both languages, and offers a check when the order is unknown", () => {
    for (const locale of ["en", "ar"]) {
        const { Admin } = messages(locale);
        const texts = Admin.Orders.Details.Actions;
        const show = (more) => getText(intl(locale, h(AlertDialog, { open: true },
            h(AcceptOrderDialog, { order: details(), onConfirm() {}, onRefresh() {}, ...more }))));
        for (const part of [Admin.Board.actions.acceptTitle, Admin.Board.actions.acceptNote, "#1042", texts.accept, texts.back]) {
            assert.ok(show().includes(part), part);
        }
        const outdated = show({ isOutdated: true });
        assert.ok(outdated.includes(texts.check) && !outdated.includes(texts.accept));
    }
});

test("both languages have the same board texts", () => {
    const paths = (value, path = "") => (typeof value === "object" ? Object.entries(value).flatMap(([key, inner]) => paths(inner, `${path}.${key}`)) : [path]);
    const [en, ar] = ["en", "ar"].map((locale) => messages(locale).Admin.Board);
    assert.deepEqual(paths(en), paths(ar));
});

const watch = (options) => {
    const observer = new QueryObserver(client, { ...options, retry: false });
    return { observer, leave: observer.subscribe(() => {}) };
};
const act = (request, target = ids) => new MutationObserver(client, adminOrderActionOptions(client, target)).mutate(request);
const saved = () => Response.json({ success: true, data: { id: "order-1", number: 1042, status: "IN_PROGRESS", action: "ACCEPTED", eventId: "e1", updatedAt: "2026-06-27T12:00:00.000Z" } });
const pageOf = (data, more) => Response.json({ success: true, data, pagination: { page: 1, hasNextPage: false, ...more } });
const statuses = () => client.getQueryData(boardKey).map(({ status }) => status);

test("a saved action makes this admin's board old, and nobody else's", async () => {
    client.setQueryData(boardKey, [item()]);
    client.setQueryData(keys.board("admin-2"), [item()]);
    answer = saved;
    await act({ action: "accept" });
    assert.equal(client.getQueryState(boardKey).isInvalidated, true);
    assert.equal(client.getQueryState(keys.board("admin-2")).isInvalidated, false);
});

test("the board refreshes right after saving, and an older poll can't put the old status back", async () => {
    client.setQueryData(boardKey, [item()]);
    let finishOld;
    let polls = 0;
    answer = ({ method }) => {
        if (method === "POST") return saved();
        if (polls++ === 0) return new Promise((resolve) => (finishOld = resolve));
        return pageOf([item({ status: "IN_PROGRESS" })]);
    };
    const { observer, leave } = watch({ ...boardOrdersOptions("admin-1"), staleTime: Infinity });
    observer.refetch();
    await wait();
    await act({ action: "accept" });
    assert.equal(requests[0].signal.aborted, true);
    finishOld(pageOf([item()]));
    await wait();
    assert.deepEqual(statuses(), ["IN_PROGRESS"]);
    leave();
});

test("a saved action stays a success when the board can't refresh, and the board stays marked old", async () => {
    client.setQueryData(boardKey, [item()]);
    answer = ({ method }) => (method === "POST" ? saved() : Response.json({}, { status: 500 }));
    const { leave } = watch({ ...boardOrdersOptions("admin-1"), staleTime: Infinity });
    assert.equal((await act({ action: "accept" })).action, "ACCEPTED");
    assert.deepEqual([statuses(), client.getQueryState(boardKey).isInvalidated, posts().length], [["PENDING"], true, 1]);
    // A failed refresh is not an order that left
    assert.equal(getBoardChange(client.getQueryData(boardKey), dropOf("PENDING")), undefined);
    leave();
});

test("the board keeps polling, and stops and hides its orders when access is lost", async () => {
    const { refetchInterval, refetchIntervalInBackground, refetchOnWindowFocus } = boardOrdersOptions("admin-1");
    assert.deepEqual([refetchIntervalInBackground, refetchOnWindowFocus], [false, "always"]);
    assert.equal(refetchInterval({ state: { error: null } }), 10_000);
    for (const status of [401, 403]) {
        assert.equal(refetchInterval({ state: { error: new Error("", { cause: status }) } }), false);
        client.clear();
        client.setQueryData(boardKey, [item()]);
        answer = () => Response.json({}, { status });
        await client.fetchQuery({ ...boardOrdersOptions("admin-1"), staleTime: 0 }).catch(() => {});
        assert.equal(client.getQueryData(boardKey), undefined);
    }
});

test("the board asks for the last 24 hours, every page, without repeats", async () => {
    answer = ({ url }) => (url.includes("page=1") ? pageOf([item(), item({ id: "order-2" })], { hasNextPage: true }) : pageOf([item({ id: "order-2" }), item({ id: "order-3" })]));
    assert.deepEqual((await fetchBoardOrders()).map(({ id }) => id), ["order-1", "order-2", "order-3"]);
    assert.equal(requests.length, 2);
    for (const { url } of requests) assert.ok(url.includes("createdWithin=24h") && url.includes("limit=100"), url);
});

test("waiting orders show the oldest first, finished ones the newest, and two statuses have no column", () => {
    const at = (status, number, hour) => item({ id: `${status}-${number}`, status, number, createdAt: `2026-06-27T${hour}:00:00.000Z` });
    const orders = Object.values(OrderStatus).flatMap((status) => [at(status, 3, "12"), at(status, 2, "10"), at(status, 1, "10")]);
    assert.deepEqual(groupByStatus(orders).map(({ status, orders }) => [status, orders.map(({ number }) => number)]), [
        ["PENDING", [1, 2, 3]], ["IN_PROGRESS", [1, 2, 3]], ["OUT_FOR_DELIVERY", [1, 2, 3]], ["DELIVERED", [3, 2, 1]], ["FAILED_DELIVERY", [3, 2, 1]],
    ]);
});

// The browser's requests go to the real routes, with a temporary database
const setupRealApi = (user = admin) => {
    answer = async ({ url, method, body }) => {
        const { pathname, search } = new URL(url, "http://test");
        const [, orderId, action] = pathname.match(/orders(?:\/([^/]+)(?:\/(.+))?)?$/);
        const headers = user.cookie;
        const { status, data } = method === "POST"
            ? await orderAction(action, orderId, { headers: { ...headers, "content-type": "application/json" }, text: body })
            : orderId ? await adminOrderDetails(orderId, { headers }) : await adminOrders(search, { headers });
        return Response.json(data, { status });
    };
};
// What the other admin does in their own browser
const asColleague = async (action, orderId, body = {}) =>
    assert.equal((await orderAction(action, orderId, { headers: colleague.cookie, body })).status, 200, action);
const addDriver = async () => {
    const { id } = await signUp({ role: "driver", name: "Karim" });
    await prisma.driverProfile.create({ data: { userId: id } });
    return id;
};
const addFailed = async () => {
    const driverId = await addDriver();
    return addOrder(customer.id, {
        status: "FAILED_DELIVERY",
        attempts: { create: { attemptNumber: 1, driverId, assignedById: admin.id, status: "FAILED", failureReason: "NO_ANSWER" } },
    });
};
const readBoard = () => client.fetchQuery({ ...boardOrdersOptions(admin.id), staleTime: 0 });
const readDetails = async (orderId) => (await client.fetchQuery({ ...adminOrderDetailsOptions({ userId: admin.id, orderId }), staleTime: 0 })).data;
// Admin A drops the card and its details are checked, as the dialog does
async function openDrop(orderId) {
    const orders = await readBoard();
    const card = orders.find(({ id }) => id === orderId);
    const drop = getBoardDrop(card, getBoardTransition(card.status).to);
    const order = await readDetails(orderId);
    const dialog = { drop, orders, order, reviewed: { attemptId: order.deliveryAttempts.at(-1)?.id } };
    assert.equal(getDropEnd(state(dialog)), undefined);
    return dialog;
}
// Confirms, and gives back what the dialog then shows
async function confirm(dialog, request) {
    const target = { userId: admin.id, orderId: dialog.drop.orderId };
    const actionError = await act(request, target).then(() => null, (error) => error);
    const orders = await readBoard().catch(() => undefined);
    const order = await readDetails(target.orderId).catch(() => undefined);
    return {
        actionError,
        problem: actionError && getOrderActionProblem(actionError),
        end: getDropEnd(state({ ...dialog, orders, order, actionError, request: request.action, isSaved: !actionError })),
        orders,
    };
}
const events = (orderId) => prisma.orderEvent.count({ where: { orderId } });

// Where the card is after each confirmation. An assigned order waits in preparation for its trip to leave
const afterDrop = { PENDING: "IN_PROGRESS", IN_PROGRESS: "IN_PROGRESS", FAILED_DELIVERY: "OUT_FOR_DELIVERY" };

test("each drop, checked and confirmed, is saved and shows where the order is", async () => {
    setupRealApi();
    for (const [status, request] of [
        ["PENDING", async () => ({ action: "accept" })],
        ["IN_PROGRESS", async () => ({ action: "assign", driverId: await addDriver() })],
        ["FAILED_DELIVERY", async (dialog) => ({ action: "reassign", driverId: await addDriver(), expectedAttemptId: dialog.reviewed.attemptId })],
    ]) {
        const { id } = status === "FAILED_DELIVERY" ? await addFailed() : await addOrder(customer.id, { status });
        const dialog = await openDrop(id);
        const { actionError, orders } = await confirm(dialog, await request(dialog));
        assert.equal(actionError, null, status);
        const card = orders.find((order) => order.id === id);
        assert.equal(card.status, afterDrop[status]);
        assert.equal(await events(id), 1);
        if (status !== "IN_PROGRESS") continue;

        // The same card dropped again now asks to send the trip out
        assert.ok(card.driver);
        const { attemptId, tripId } = card.activeDelivery;
        assert.deepEqual(getBoardDrop(card, "OUT_FOR_DELIVERY", true), { orderId: id, from: status, attemptId, to: "OUT_FOR_DELIVERY", action: "go", tripId });
        assert.equal((await dispatch(admin, tripId, [attemptId])).status, 200);
        assert.equal((await readBoard()).find((order) => order.id === id).status, "OUT_FOR_DELIVERY");
        assert.equal(await events(id), 2);
    }
});

test("another admin decides a pending order first, and their answer stays", async () => {
    setupRealApi();
    for (const [action, body] of [["accept", {}], ["reject", { reason: "Out of stock" }]]) {
        const { id } = await addOrder(customer.id);
        const dialog = await openDrop(id);
        await asColleague(action, id, body);
        // Already known to the board, before anything is sent
        assert.equal(getBoardChange(await readBoard(), dialog.drop), "changed");

        const { problem, end } = await confirm(dialog, { action: "accept" });
        assert.deepEqual([problem, end], ["INVALID_ORDER_TRANSITION", "INVALID_ORDER_TRANSITION"]);
        assert.equal(await events(id), 1);
    }
});

test("another admin assigns the order, or takes the chosen driver", async () => {
    setupRealApi();
    const order = await addOrder(customer.id, { status: "IN_PROGRESS" });
    const dialog = await openDrop(order.id);
    const driverId = await addDriver();
    await asColleague("assign", order.id, { driverId });
    const taken = await confirm(dialog, { action: "assign", driverId: await addDriver() });
    // The order is still in preparation, what changed is that it has a driver
    assert.deepEqual([taken.problem, taken.end, await events(order.id)], ["ORDER_STATE_CONFLICT", "ORDER_STATE_CONFLICT", 1]);
    assert.equal(await prisma.deliveryAttempt.count({ where: { orderId: order.id } }), 1);

    // That driver hasn't left, so they can take more
    const other = await addOrder(customer.id, { status: "IN_PROGRESS" });
    assert.equal((await confirm(await openDrop(other.id), { action: "assign", driverId })).actionError, null);

    // After leaving they are busy. The order still needs a driver, so the dialog stays
    const waiting = await prisma.deliveryAttempt.findMany({ where: { driverId, status: "ASSIGNED" } });
    assert.equal((await dispatch(admin, waiting[0].tripId, waiting.map(({ id }) => id))).status, 200);
    const late = await addOrder(customer.id, { status: "IN_PROGRESS" });
    const refused = await confirm(await openDrop(late.id), { action: "assign", driverId });
    assert.deepEqual([refused.problem, refused.end, await events(late.id)], ["DRIVER_BUSY", undefined, 0]);
});

test("a failure that was closed, or happened again, can't be reassigned from the old dialog", async () => {
    setupRealApi();
    const closed = await addFailed();
    let dialog = await openDrop(closed.id);
    await asColleague("close-failure", closed.id, { reason: "Refunded" });
    // The card stays in its column, only the server and the details know
    assert.equal(getBoardChange(await readBoard(), dialog.drop), undefined);
    let result = await confirm(dialog, { action: "reassign", driverId: await addDriver(), expectedAttemptId: dialog.reviewed.attemptId });
    assert.deepEqual([result.problem, result.end], Array(2).fill("DELIVERY_FAILURE_ALREADY_RESOLVED"));

    const again = await addFailed();
    dialog = await openDrop(again.id);
    await asColleague("reassign", again.id, { driverId: await addDriver(), expectedAttemptId: dialog.reviewed.attemptId });
    // The new driver fails too
    await prisma.deliveryAttempt.updateMany({ where: { orderId: again.id, status: "ASSIGNED" }, data: { status: "FAILED", failureReason: "NO_ANSWER" } });
    await prisma.order.update({ where: { id: again.id }, data: { status: "FAILED_DELIVERY" } });
    result = await confirm(dialog, { action: "reassign", driverId: await addDriver(), expectedAttemptId: dialog.reviewed.attemptId });
    assert.deepEqual([result.problem, result.end], Array(2).fill("DELIVERY_ATTEMPT_CHANGED"));
    assert.equal(await prisma.deliveryAttempt.count({ where: { orderId: again.id } }), 2);
});

test("an order older than 24 hours leaves the board, and its open dialog closes", async () => {
    setupRealApi();
    const hoursAgo = (hours) => new Date(Date.now() - hours * 60 * 60 * 1000);
    const recent = await addOrder(customer.id, { createdAt: hoursAgo(23) });
    const old = await addOrder(customer.id, { createdAt: hoursAgo(25) });
    const shown = (await readBoard()).map(({ id }) => id);
    assert.ok(shown.includes(recent.id) && !shown.includes(old.id));

    const dialog = await openDrop(recent.id);
    await prisma.order.update({ where: { id: recent.id }, data: { createdAt: hoursAgo(25) } });
    assert.equal(getDropEnd(state({ ...dialog, orders: await readBoard() })), "left");
});

test("lost permission and an ended session save nothing and clear the board", async () => {
    for (const [lose, status] of [
        [(user) => prisma.user.update({ where: { id: user.id }, data: { role: "user" } }), 403],
        [(user) => prisma.session.deleteMany({ where: { userId: user.id } }), 401],
    ]) {
        const user = await signUp({ role: "admin" });
        setupRealApi(user);
        const { id } = await addOrder(customer.id);
        const dialog = await openDrop(id);
        await lose(user);
        const { actionError, end, orders } = await confirm(dialog, { action: "accept" });
        assert.deepEqual([actionError.cause, end, orders], [status, "noAccess", undefined]);
        assert.equal(await events(id), 0);
        client.clear();
    }
});
