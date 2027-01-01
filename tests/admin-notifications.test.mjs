import fs from "node:fs";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { NextRequest } from "next/server.js";
import { environmentManager, InfiniteQueryObserver, QueryClient, QueryClientProvider, QueryObserver } from "@tanstack/react-query";
import { addAddress, addNotification, addOrder, addZone, adminOrders, notifications, placeOrder, prisma, signUp } from "./helpers.mjs";
import { seedMenu } from "./fixtures.mjs";
import { load, requestHeaders, stop } from "./setup.mjs";

const route = await load("app/api/admin/notifications/route.ts");
const { adminOrdersOptions } = await load("features/admin-orders/_hooks/use-admin-orders.ts");
const { notificationsOptions } = await load("features/notifications/_hooks/use-notifications.ts");
const url = "http://localhost:3000/api/admin/notifications";
after(() => stop(prisma));

async function call(headers, method = "GET", query = "") {
    const request = new NextRequest(url + query, { method, headers });
    const response = await requestHeaders.run(request.headers, () => route[method](request));
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    return { status: response.status, data: await response.json() };
}

const mark = (headers, id) => call(headers, "PATCH", "?id=" + id);
const alert = (recipientId, orderId) => addNotification(recipientId, orderId, "NEW_ORDER", {
    event: { create: { orderId, action: "CREATED", toStatus: "PENDING" } },
});

test("admin feeds require active administrators and protect cookie writes", async () => {
    for (const [headers, status] of [
        [{}, 401], [(await signUp()).cookie, 403], [(await signUp({ role: "driver" })).bearer, 403],
        [(await signUp({ role: "admin", archivedAt: new Date() })).cookie, 403],
        [(await signUp({ role: "admin", banned: true })).bearer, 403],
    ]) {
        assert.equal((await call(headers)).status, status);
        assert.equal((await mark(headers, "missing")).status, status);
    }
    const admin = await signUp({ role: "admin" });
    assert.equal((await mark({ cookie: admin.cookie.cookie }, "x")).status, 403);
    assert.equal((await mark({ ...admin.cookie, origin: "https://other.example" }, "x")).status, 403);
    assert.equal((await mark({ ...admin.cookie, authorization: "Bearer invalid" }, "x")).status, 401);
    assert.equal((await mark(admin.bearer, "")).status, 400);
    assert.equal((await call(admin.cookie, "GET", "?cursor=")).status, 400);
});

test("admin notifications are private, link by order id, and never mix with the customer feed", async () => {
    const admin = await signUp({ role: "admin" });
    const other = await signUp({ role: "admin" });
    const order = await addOrder((await signUp()).id);
    const own = await alert(admin.id, (await addOrder(admin.id)).id);
    const item = await alert(admin.id, order.id);
    await addNotification(admin.id, order.id, "ORDER_ACCEPTED");
    for (const headers of [admin.cookie, admin.bearer]) {
        const page = await call(headers);
        assert.equal(page.status, 200);
        assert.deepEqual(page.data, { notifications: [
            { id: item.id, type: "NEW_ORDER", orderId: order.id, orderNumber: order.number, isRead: false },
        ], unreadCount: 1, nextCursor: null });
    }
    // The customer feed is for customers
    assert.equal((await notifications("GET", "", { headers: admin.cookie })).status, 403);
    assert.equal((await mark(admin.cookie, own.id)).status, 404);
    assert.equal((await mark(other.bearer, item.id)).status, 404);
    assert.equal((await call(other.cookie, "GET", "?cursor=" + item.id)).status, 404);
    assert.equal((await mark(admin.cookie, item.id)).status, 200);
    assert.equal((await mark(admin.bearer, item.id)).status, 200);
    const page = (await call(admin.bearer)).data;
    assert.equal(page.unreadCount, 0);
    assert.equal(page.notifications[0].isRead, true);
});

test("delivery outcomes only reach an admin page that asks, and never one's own order", async () => {
    const admin = await signUp({ role: "admin" });
    const order = await addOrder((await signUp()).id);
    const own = await addNotification(admin.id, (await addOrder(admin.id)).id, "DELIVERY_FAILED");
    const delivered = await addNotification(admin.id, order.id, "ORDER_DELIVERED");
    const failed = await addNotification(admin.id, order.id, "DELIVERY_FAILED");
    for (const query of ["", "?include=combos", "?include=other"]) {
        assert.deepEqual((await call(admin.cookie, "GET", query)).data, { notifications: [], unreadCount: 0, nextCursor: null });
    }
    for (const query of ["?include=outcomes", "?include=combos,outcomes"]) {
        const { data } = await call(admin.cookie, "GET", query);
        assert.equal(data.unreadCount, 2);
        assert.deepEqual(
            data.notifications.map(({ id, type, orderId }) => [id, type, orderId]).sort(),
            [[delivered.id, "ORDER_DELIVERED", order.id], [failed.id, "DELIVERY_FAILED", order.id]].sort(),
        );
    }
    assert.equal((await mark(admin.cookie, own.id)).status, 404);
    assert.equal((await mark(admin.cookie, failed.id)).status, 200);
    assert.equal((await call(admin.cookie, "GET", "?include=outcomes")).data.unreadCount, 1);
});

test("cursor pagination and unread count cover the whole admin feed", async () => {
    const admin = await signUp({ role: "admin" });
    const customer = await signUp();
    for (let i = 0; i < 11; i++) await alert(admin.id, (await addOrder(customer.id)).id);
    const first = (await call(admin.cookie)).data;
    const last = (await call(admin.cookie, "GET", "?cursor=" + first.nextCursor)).data;
    assert.equal(first.unreadCount, 11);
    assert.equal(first.notifications.length, 10);
    assert.equal(last.notifications.length, 1);
    assert.equal(last.nextCursor, null);
    assert.equal(new Set([...first.notifications, ...last.notifications].map(n => n.id)).size, 11);
});

test("polling refreshes a filtered admin table and bell after a real checkout, without manual refetch", async (t) => {
    const admin = await signUp({ role: "admin" });
    const customer = await signUp({ phoneNumber: "01012345678" });
    const menu = await seedMenu();
    await addZone(0, 10, 25);
    const addressId = await addAddress(customer);
    await prisma.restaurantSettings.create({ data: { nameAr: "Test", isOpen: true } });
    const client = new QueryClient();
    const filters = { page: 1, limit: 10, status: "PENDING", sort: "desc", sortBy: "createdAt" };
    const orders = adminOrdersOptions({ userId: admin.id, filters });
    const bell = notificationsOptions("admin", admin.id, 10_000);
    for (const options of [orders, bell]) {
        assert.equal(options.refetchInterval({ state: {} }), 10_000);
        for (const cause of [401, 403]) {
            assert.equal(options.refetchInterval({ state: { error: { cause } } }), false);
        }
    }
    const original = globalThis.fetch;
    environmentManager.setIsServer(() => false);
    globalThis.fetch = async path => {
        const { pathname, search } = new URL(path, url);
        assert.ok(["/api/admin/notifications", "/api/admin/orders"].includes(pathname));
        const { status, data } = pathname.endsWith("/orders")
            ? await adminOrders(search, { headers: admin.cookie })
            : await call(admin.cookie, "GET", search);
        return Response.json(data, { status });
    };
    // Advance the real query intervals only between completed requests.
    t.mock.timers.enable({ apis: ["setInterval"] });
    const table = new QueryObserver(client, orders);
    const feed = new InfiniteQueryObserver(client, bell);
    const offTable = table.subscribe(() => {});
    const offFeed = feed.subscribe(() => {});
    async function settle() {
        const end = Date.now() + 15000;
        while (client.isFetching()) {
            assert.ok(Date.now() < end, "request timed out");
            await new Promise(resolve => setTimeout(resolve, 20));
        }
        assert.ifError(table.getCurrentResult().error);
        assert.ifError(feed.getCurrentResult().error);
    }
    try {
        await settle();
        assert.equal(feed.getCurrentResult().data.pages[0].unreadCount, 0);
        const body = {
            submissionKey: crypto.randomUUID(), addressId, buildingNumber: "12",
            items: [{ productSlug: "kebda", variantId: menu.kebda.fino, weightGrams: null, extraSlugs: [], customerNotes: null, quantity: 1 }],
        };
        const result = await placeOrder({ headers: customer.cookie, body });
        assert.equal(result.status, 201);
        const orderId = result.data.data.id;
        t.mock.timers.tick(9_999);
        assert.equal(client.isFetching(), 0);
        assert.equal(feed.getCurrentResult().data.pages[0].unreadCount, 0);
        t.mock.timers.tick(1);
        await settle();
        assert.ok(table.getCurrentResult().data.data.some(row => row.id === orderId));
        assert.equal(feed.getCurrentResult().data.pages[0].unreadCount, 1);
        const item = feed.getCurrentResult().data.pages[0].notifications[0];
        assert.equal(item.orderId, orderId);
        assert.equal((await mark(admin.cookie, item.id)).status, 200);
        t.mock.timers.tick(10_000);
        await settle();
        assert.equal(feed.getCurrentResult().data.pages[0].unreadCount, 0);
    } finally {
        offFeed();
        offTable();
        client.clear();
        globalThis.fetch = original;
    }
});

test("the admin item uses the localized new-order message and opens the order by ID", async () => {
    const { NotificationItem } = await load("features/notifications/_components/notification-item.tsx");
    const client = new QueryClient();
    for (const locale of ["ar", "en"]) {
        const messages = JSON.parse(fs.readFileSync("messages/" + locale + ".json", "utf8"));
        const notification = { id: "n", orderId: "order-id", orderNumber: 421, type: "NEW_ORDER", isRead: false };
        const item = h(NotificationItem, { notification, userId: "a", ordersHref: "/admin/orders" });
        const html = renderToStaticMarkup(h(NextIntlClientProvider, { locale, messages, timeZone: "UTC" },
            h(QueryClientProvider, { client }, item)));
        assert.ok(html.includes(messages.Notifications.adminNewOrder.title));
        assert.match(html, /href="\/admin\/orders\/order-id"/);
        assert.match(html, /#421/);
    }
    client.clear();
});
test("bulk read respects the visible feed boundary and the recipient", async () => {
    const admin = await signUp({ role: "admin" });
    const other = await signUp({ role: "admin" });
    const customer = await signUp();
    const order = await addOrder(customer.id);
    const row = await alert(admin.id, order.id);
    const later = await alert(admin.id, (await addOrder(customer.id)).id);
    await prisma.notification.update({ where: { id: row.id }, data: { createdAt: new Date("2020-01-01") } });
    const query = "?through=" + row.id;
    assert.equal((await call({}, "PATCH", query)).status, 401);
    assert.equal((await call(customer.cookie, "PATCH", query)).status, 403);
    assert.equal((await call(other.cookie, "PATCH", query)).status, 404);
    assert.deepEqual((await call(admin.bearer, "PATCH", query)).data, { count: 1 });
    assert.deepEqual((await call(admin.cookie, "PATCH", query)).data, { count: 0 });
    assert.equal((await prisma.notification.findUniqueOrThrow({ where: { id: later.id } })).readAt, null);
});
