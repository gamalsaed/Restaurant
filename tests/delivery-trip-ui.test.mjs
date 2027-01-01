// The board and the admin's confirmations for delivery trips. Dragging, focus and toasts need a browser
import assert from "node:assert/strict";
import fs from "node:fs";
import { after, afterEach, before, beforeEach, test } from "node:test";
import { environmentManager, MutationObserver, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { createElement as h, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { addDriver } from "./driver.helpers.mjs";
import { adminOrderDetails, adminOrders, orderAction, prisma, send, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";
import {
    addAdmin, addDispatchedTrip, addReadyOrder, addTrip, dispatch, getTrip, statusOf, withdraw,
} from "./trip.helpers.mjs";

const admins = "app/[locale]/(admin)/admin";
const page = `${admins}/orders/[orderId]/_components`;
const feature = "features/admin-orders";
const { getBoardChange, getBoardDrop, getOrderTransition, getWaitingTripId } = await load(`${admins}/_utils/board-transitions.utils.ts`);
const { useBoardDnd } = await load(`${admins}/_hooks/use-board-dnd.ts`);
const { BoardDnd } = await load(`${admins}/_components/board-dnd.tsx`);
const { DispatchTrip } = await load(`${page}/dispatch-trip.tsx`);
const { ReplaceDriverReview } = await load(`${page}/replace-driver-review.tsx`);
const { OrderTrip } = await load(`${page}/order-trip.tsx`);
const { DriverTrip } = await load(`${admins}/delivery/[driverId]/_components/driver-trip.tsx`);
const { AlertDialog } = await load("components/ui/alert-dialog.tsx");
const { dispatchTripOptions, withdrawAssignmentOptions } = await load(`${feature}/_hooks/use-delivery-trip.ts`);
const { adminOrderActionOptions } = await load(`${feature}/_hooks/use-admin-order-actions.ts`);
const { adminOrdersKeys: keys } = await load(`${feature}/_utils/admin-orders-query.utils.ts`);
const { getDispatchProblem, getWithdrawalProblem } = await load(`${feature}/_utils/delivery-trip.utils.ts`);

// dnd-kit's events say if a keyboard or a pointer started the drag, Node has no such class
globalThis.KeyboardEvent ??= class KeyboardEvent extends Event {};

const realFetch = globalThis.fetch;
const driverRoute = await load("app/api/admin/drivers/[driverId]/route.ts");
let client, admin, customer, requests;
before(async () => {
    [admin, customer] = [await addAdmin(), await signUp()];
});
beforeEach(() => {
    environmentManager.setIsServer(() => false);
    // No clean up timers, so the file ends when the tests do
    client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { gcTime: Infinity } } });
    requests = [];
    // The browser's writes go to the real routes. Nothing reaches a real server
    globalThis.fetch = async (url, { method = "GET", body } = {}) => {
        const { pathname } = new URL(url, "http://test");
        requests.push({ method, pathname, body: body && JSON.parse(body) });
        const options = { headers: { ...admin.cookie, "content-type": "application/json" }, text: body };
        let response;
        const [, tripId] = pathname.match(/delivery-trips\/([^/]+)\/dispatch$/) ?? [];
        const [, orderId, action] = pathname.match(/orders\/([^/]+)\/(.+)$/) ?? [];
        if (tripId) response = await dispatch(admin, tripId, [], options);
        else if (action === "withdraw-assignment") response = await withdraw(admin, { id: orderId }, {}, options);
        else if (action) response = await orderAction(action, orderId, options);
        else throw new Error(`No route for ${pathname}`);
        return Response.json(response.data, { status: response.status });
    };
});
afterEach(() => client.clear());
after(() => {
    globalThis.fetch = realFetch;
    return stop(prisma);
});

const messages = (locale) => JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)));
// A missing translation is an error here, not a key on the screen
const intl = (locale, element) =>
    renderToStaticMarkup(h(NextIntlClientProvider, { locale, messages: messages(locale), timeZone: "UTC", onError: (error) => { throw error; } },
        h(QueryClientProvider, { client }, element)));
const getText = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();
const settings = { timeZone: "UTC", currency: "EGP" };

const boardRows = async () => {
    const { data } = await adminOrders("?limit=100", { headers: admin.cookie });
    return data.data;
};
const rowOf = async (order) => (await boardRows()).find(({ id }) => id === order.id);
const board = (orders, { canProcess = true, locale = "en" } = {}) => {
    // The drag overlay asks the browser about reduced motion
    globalThis.window = { matchMedia: () => ({ matches: false }) };
    try {
        return intl(locale, h(BoardDnd, { orders, isError: false, canProcess, onOrderDrop() {}, onGo() {}, retry: null, ...settings }));
    } finally {
        delete globalThis.window;
    }
};
// The list item around a card, and the card's link inside it
const itemOf = (html, { id }) => html.split(/<li[\s>]/).find((part) => part.includes(`data-order-id="${id}"`)).split("</li>")[0];
const linkOf = (item) => item.slice(item.indexOf("<a"), item.indexOf("</a>"));

// Plays a drag through the real hook, the same way operations-board.test.mjs does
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
const dragTo = (order, over, canProcess = true) => {
    const drops = [];
    drag(() => ({ orders: [order], isError: false, canProcess, onOrderDrop: (drop) => drops.push(drop) }), [
        (hook) => hook.contextProps.onDragStart({ active: { id: order.id }, activatorEvent: new KeyboardEvent("keydown") }),
        (hook) => hook.contextProps.onDragEnd({ over: { id: over } }),
    ]);
    return drops;
};

test("dragging asks for a driver when there is none, and for the trip's confirmation when there is", async () => {
    const order = await addReadyOrder(customer.id);
    const free = await rowOf(order);
    assert.deepEqual(dragTo(free, "OUT_FOR_DELIVERY"), [{ orderId: order.id, from: "IN_PROGRESS", to: "OUT_FOR_DELIVERY", action: "assign" }]);

    const driver = await addDriver({ name: "Karim" });
    const { data } = await orderAction("assign", order.id, { headers: admin.cookie, body: { driverId: driver.id } });
    const { id: attemptId, tripId } = data.data.deliveryAttempt;
    const waiting = await rowOf(order);

    assert.deepEqual([waiting.status, waiting.driver.name, waiting.activeDelivery], ["IN_PROGRESS", "Karim", { attemptId, tripId, tripStatus: "PREPARING" }]);
    assert.equal(getWaitingTripId(waiting), tripId);
    assert.deepEqual(dragTo(waiting, "OUT_FOR_DELIVERY"), [{ orderId: order.id, from: "IN_PROGRESS", attemptId, to: "OUT_FOR_DELIVERY", action: "go", tripId }]);
    // Without the permission the card doesn't move at all
    assert.deepEqual(dragTo(waiting, "OUT_FOR_DELIVERY", false), []);
    assert.equal(getOrderTransition(waiting, false), undefined);
    // A card picked up before the driver was given is old
    assert.equal(getBoardChange(await boardRows(), getBoardDrop(free, "OUT_FOR_DELIVERY", true)), "changed");
});

test("a waiting card shows its driver and a Go button outside the link", async () => {
    const driver = await addDriver({ name: "Karim" });
    const { orders: [order] } = await addTrip(admin, customer.id, driver, [120]);
    const row = await rowOf(order);

    for (const locale of ["en", "ar"]) {
        const { Admin } = messages(locale);
        const item = itemOf(board([row], { locale }), order);
        for (const part of ["Karim", Admin.Board.waiting]) assert.ok(getText(linkOf(item)).includes(part), part);
        // A press on the button can't open the order
        assert.equal(linkOf(item).includes("<button"), false);
        assert.ok(item.slice(item.indexOf("</a>")).includes(Admin.Orders.Dispatch.go), locale);
    }
    assert.ok(itemOf(board([row]), order).includes('aria-label="Go, start Karim&#x27;s trip"'));
    assert.equal(itemOf(board([row], { canProcess: false }), order).includes("<button"), false);

    assert.equal((await dispatch(admin, row.activeDelivery.tripId, [row.activeDelivery.attemptId])).status, 200);
    const gone = await rowOf(order);
    const item = itemOf(board([gone]), order);
    assert.deepEqual([gone.status, getText(item).includes("Karim"), item.includes("<button"), getText(item).includes(messages("en").Admin.Board.waiting)], ["OUT_FOR_DELIVERY", true, false, false]);
});

const mutate = (options, variables) => new MutationObserver(client, options).mutate(variables);
const preview = async (tripId) => (await getTrip(admin, tripId)).data.data;
const cache = (queryKey) => client.setQueryData(queryKey, {});
const isOld = (queryKey) => client.getQueryState(queryKey).isInvalidated;

test("confirming sends exactly the reviewed deliveries, and makes the screens load again", async () => {
    const trip = await addTrip(admin, customer.id, await addDriver(), [100, 200]);
    const reviewed = await preview(trip.id);
    const screens = [keys.trip("u", trip.id), keys.board("u"), keys.detail("u", trip.orders[1].id)];
    screens.forEach(cache);
    let sent;

    await mutate(dispatchTripOptions(client, { userId: "u", tripId: trip.id, onDispatched: (result) => (sent = result) }), reviewed);

    assert.deepEqual(requests.map(({ method, body }) => [method, body]), [["POST", { expectedAttemptIds: trip.attemptIds }]]);
    assert.equal(sent.status, "ON_THE_WAY");
    assert.deepEqual(screens.map(isOld), [true, true, true]);
    assert.deepEqual(await statusOf(trip.orders), ["OUT_FOR_DELIVERY", "OUT_FOR_DELIVERY"]);
});

test("an old preview can't send out a trip that changed", async () => {
    const driver = await addDriver();
    const trip = await addTrip(admin, customer.id, driver, [100]);
    const reviewed = await preview(trip.id);
    await addTrip(admin, customer.id, driver, [100]);

    const error = await mutate(dispatchTripOptions(client, { userId: "u", tripId: trip.id, onDispatched: assert.fail }), reviewed)
        .then(assert.fail, (error) => error);

    assert.equal(getDispatchProblem(error), "TRIP_CHANGED");
    assert.equal(requests.length, 1);
    assert.deepEqual(await statusOf(trip.orders), ["IN_PROGRESS"]);
});

test("withdrawing from the order's page sends what was shown", async () => {
    const driver = await addDriver();
    const trip = await addTrip(admin, customer.id, driver, [100]);
    const [order] = trip.orders;
    const options = () => withdrawAssignmentOptions(client, { userId: "u", tripId: trip.id, orderId: order.id, driverId: driver.id, onWithdrawn() {} });
    const request = { attemptId: order.attemptId, reason: "" };

    const result = await mutate(options(), request);
    assert.equal(result.tripStatus, "CANCELLED");
    assert.deepEqual(requests[0].body, { expectedAttemptId: order.attemptId, expectedTripId: trip.id, reason: "" });

    const error = await mutate(options(), request).then(assert.fail, (error) => error);
    assert.equal(getWithdrawalProblem(error), "DELIVERY_ATTEMPT_CHANGED");
});

test("confirming a replacement of the whole trip moves it, and makes both drivers' screens old", async () => {
    const [first, second] = [await addDriver(), await addDriver()];
    const trip = await addDispatchedTrip(admin, customer.id, first, [100, 200]);
    const [order, other] = trip.orders;
    const screens = [keys.trip("u", trip.id), keys.detail("u", other.id)];
    screens.forEach(cache);
    const request = { action: "replace-driver", driverId: second.id, expectedAttemptId: order.attemptId, expectedTripAttemptIds: trip.attemptIds };

    const result = await mutate(adminOrderActionOptions(client, { userId: "u", orderId: order.id }), request);

    assert.deepEqual(result.transferredOrders.map(({ id }) => id), [order.id, other.id]);
    assert.deepEqual(requests[0].body, { driverId: second.id, expectedAttemptId: order.attemptId, expectedTripAttemptIds: trip.attemptIds });
    assert.deepEqual(screens.map(isOld), [true, true]);
});

// A saved preview, as the dialog has it. Only a browser can answer with a newer one
const showTrip = (data, locale, attemptId) => {
    client.setQueryData(keys.trip("u", data.id), { success: true, data });
    return getText(intl(locale, h(AlertDialog, { open: true },
        h(DispatchTrip, { userId: "u", tripId: data.id, attemptId, onClose() {}, onDispatched() {}, ...settings }))));
};

test("the Go confirmation says when the trip left, or the order it was opened from did", async () => {
    const trip = await addTrip(admin, customer.id, await addDriver(), [100]);
    const waiting = await preview(trip.id);

    for (const locale of ["en", "ar"]) {
        const texts = messages(locale).Admin.Orders.Dispatch;
        const left = showTrip({ ...waiting, status: "ON_THE_WAY" }, locale);
        assert.ok(left.includes(texts.problems.TRIP_NOT_PREPARING) && !left.includes(texts.confirm));
        const other = showTrip(waiting, locale, "withdrawn-meanwhile");
        assert.ok(other.includes(texts.problems.orderLeft) && !other.includes(texts.confirm));
    }
});

test("both replacement steps name the drivers, and say when the order left the trip", async () => {
    const trip = await addDispatchedTrip(admin, customer.id, await addDriver({ name: "Karim" }), [100, 200]);
    const data = await preview(trip.id);
    const show = (locale, attemptId) => {
        client.setQueryData(keys.trip("u", data.id), { success: true, data });
        return getText(intl(locale, h(AlertDialog, { open: true }, h(ReplaceDriverReview, {
            userId: "u", tripId: data.id, attemptId, orderNumber: trip.orders[0].number,
            currentDriver: data.driver, newDriver: { id: "next", number: 9, name: "Tarek" },
            reason: "", onReasonChange() {}, onConfirm() {}, onBack() {}, onRefresh() {},
            isPending: false, isOutdated: false, isRefreshing: false, ...settings,
        }))));
    };

    for (const locale of ["en", "ar"]) {
        const texts = messages(locale).Admin.Orders.Replace;
        const open = show(locale, trip.attemptIds[0]);
        for (const part of [texts.title, "Karim", "Tarek", texts.noteTitle]) assert.ok(open.includes(part), part);
        assert.equal(open.includes(texts.gone), false);
        assert.ok(show(locale, "moved-meanwhile").includes(texts.gone));
    }
});

test("the order's page offers Go and withdrawal only while the order waits, to who may use them", async () => {
    const driver = await addDriver({ name: "Karim" });
    const trip = await addTrip(admin, customer.id, driver, [100]);
    const read = async () => (await adminOrderDetails(trip.orders[0].id, { headers: admin.cookie })).data.data;
    const show = (order, canProcess = true, locale = "en") =>
        getText(intl(locale, h(OrderTrip, { userId: "u", order, canProcess, ...settings })));

    for (const locale of ["en", "ar"]) {
        const { Dispatch, Trip } = messages(locale).Admin.Orders;
        const text = show(await read(), true, locale);
        for (const part of ["Karim", Trip.waiting, Trip.withdraw, Dispatch.go]) assert.ok(text.includes(part), part);
        const readOnly = show(await read(), false, locale);
        assert.ok(readOnly.includes(Trip.waiting) && !readOnly.includes(Trip.withdraw));
    }

    await prisma.driverProfile.update({ where: { userId: driver.id }, data: { isAvailable: false } });
    assert.ok(show(await read()).includes(messages("en").Admin.Orders.Dispatch.problems.DRIVER_UNAVAILABLE));
    await prisma.driverProfile.update({ where: { userId: driver.id }, data: { isAvailable: true } });
    assert.equal((await dispatch(admin, trip.id, trip.attemptIds)).status, 200);
    assert.equal(show(await read()), "");
});

test("the driver's page offers Go and withdrawal only while the trip waits, to who may use them", async () => {
    const driver = await addDriver({ name: "Karim" });
    const trip = await addTrip(admin, customer.id, driver, [100]);
    const show = async (canProcess = true, locale = "en") => {
        client.setQueryData(keys.trip("u", trip.id), { success: true, data: await preview(trip.id) });
        const { data } = await send(driverRoute, "GET", `/admin/drivers/${driver.id}`, { headers: admin.cookie, params: { driverId: driver.id } });
        return intl(locale, h(DriverTrip, { userId: "u", driver: data.data, canProcess, canViewOrders: true, ...settings }));
    };
    const buttons = (html) => [...html.matchAll(/<button.*?<\/button>/g)].map(([button]) => getText(button));

    for (const locale of ["en", "ar"]) {
        const { Drivers, Orders } = messages(locale).Admin;
        const html = await show(true, locale);
        assert.ok(getText(html).includes(Drivers.Details.Trip.preparing), locale);
        assert.deepEqual(buttons(html), [Drivers.Details.Trip.withdraw, Orders.Dispatch.go], locale);
        assert.deepEqual(buttons(await show(false, locale)), [], locale);
    }

    assert.equal((await dispatch(admin, trip.id, trip.attemptIds)).status, 200);
    const left = await show();
    assert.ok(getText(left).includes(messages("en").Admin.Drivers.Details.Trip.onTheWay));
    assert.deepEqual(buttons(left), []);
});
