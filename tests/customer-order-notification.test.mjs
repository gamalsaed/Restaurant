import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import fs from "node:fs";
import {
    addAddress, addNotification, addOrder, addZone, notificationActions, notifications,
    orderAction, placeOrder, prisma, run, signUp,
} from "./helpers.mjs";
import { seedMenu } from "./fixtures.mjs";
import { load, stop } from "./setup.mjs";

const account = "app/[locale]/(customer)/account";
const { getUser } = await load(account + "/_services/account.service.ts");
const { getCustomerOrders, getCustomerOrderByNumber } = await load(account + "/orders/_services/order.service.ts");
const { NotificationItem } = await load("features/notifications/_components/notification-item.tsx");
const details = (headers, number) => run(headers, async () => getCustomerOrderByNumber((await getUser()).id, number));
after(() => stop(prisma));

test("customer notification opens the saved order after acceptance, including on a second visit", async () => {
    const customer = await signUp({ phoneNumber: "01012345678" });
    const admin = await signUp({ role: "admin" });
    const menu = await seedMenu();
    await addZone(0, 10, 25);
    await prisma.restaurantSettings.create({ data: { nameAr: "Test", isOpen: true } });
    const body = {
        addressId: await addAddress(customer), submissionKey: crypto.randomUUID(), buildingNumber: "12",
        items: [{ productSlug: "kebda", variantId: menu.kebda.fino, quantity: 1, weightGrams: null, extraSlugs: [], customerNotes: null }],
    };
    const placed = await placeOrder({ headers: customer.cookie, body });
    assert.equal(placed.status, 201);
    const { id, number } = placed.data.data;
    const accepted = await orderAction("accept", id, { headers: admin.cookie });
    assert.equal(accepted.status, 200);
    const page = await notifications("GET", "", { headers: customer.cookie });
    const [item] = page.data.notifications;
    assert.equal(item.type, "ORDER_ACCEPTED");
    assert.equal(item.orderNumber, number);

    for (const locale of ["ar", "en"]) {
        const messages = JSON.parse(fs.readFileSync("messages/" + locale + ".json", "utf8"));
        const client = new QueryClient();
        const link = h(NotificationItem, { notification: item, userId: customer.id, ordersHref: "/account/orders" });
        const html = renderToStaticMarkup(h(NextIntlClientProvider, { locale, messages, timeZone: "UTC" },
            h(QueryClientProvider, { client }, link)));
        client.clear();
        const target = html.match(/href="\/account\/orders\/(\d+)"/)?.[1];
        assert.equal(target, String(number));
        assert.equal((await run(customer.cookie, () => notificationActions.markAsRead(item.id))).error, null);
        const saved = await details(customer.cookie, target);
        assert.equal(saved.status, "IN_PROGRESS");
        assert.equal(saved.number, number);
        assert.equal(saved.items[0].productNameEn, "Alexandrian liver");
        assert.equal(saved.address, "12 Test Street");
        assert.deepEqual([saved.items[0].lineTotal, saved.deliveryFee, saved.total], [55, 25, 80]);
        assert.equal("submissionKey" in saved, false);
    }
    assert.equal((await notifications("GET", "", { headers: customer.cookie })).data.unreadCount, 0);
});

test("another customer's order, missing orders, and invalid numbers never return details", async () => {
    const customer = await signUp({ role: "user,admin" });
    const stranger = await signUp();
    const order = await addOrder(customer.id, { number: 1048, status: "DELIVERED" });
    await addNotification(customer.id, order.id, "ORDER_DELIVERED");
    assert.equal((await details(customer.bearer, "1048")).status, "DELIVERED");
    assert.equal(await details(stranger.cookie, "1048"), null);
    assert.equal(await details(stranger.bearer, "1048"), null);
    assert.deepEqual(await getCustomerOrders(stranger.id), []);
    assert.deepEqual((await getCustomerOrders(customer.id)).map(o => o.number), [1048]);
    for (const number of ["1042", "1029", "", "0", "-1", "1e2", "1.5", "01048", "2147483648", "1048x"]) {
        assert.equal(await getCustomerOrderByNumber(customer.id, number), null);
    }
});

test("account guards still apply before following a notification", async () => {
    await assert.rejects(details({}, "1"), { href: "/sign-in" });
    for (const data of [{ role: "admin" }, { role: "driver" }, { archivedAt: new Date() }, { banned: true }]) {
        const user = await signUp(data);
        await assert.rejects(details(user.cookie, "1"), { href: "/not-allowed" });
    }
});
