import assert from "node:assert/strict";
import fs from "node:fs";
import { after, test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { prisma, run, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const page = "app/[locale]/(admin)/admin/orders";
const { OrdersFilters } = await load(`${page}/_components/orders-filters.tsx`);
const { getToday, hasSameName } = await load(`${page}/_utils/orders-filters.utils.ts`);
const { getAdmin } = await load("app/[locale]/(admin)/_services/admin.service.ts");
const { getRestaurantSettings } = await load("features/admin-orders/_services/restaurant-settings.service.ts");
const { OrderStatus } = await load("../generated/prisma/enums.ts");

after(() => stop(prisma));

const messages = (locale) => JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)));
const drivers = [
    { id: "d1", number: 1, name: "Karim" },
    { id: "d2", number: 2, name: "Tarek" },
    { id: "d3", number: 3, name: "Karim " },
];
const timeZone = "Africa/Cairo";

function render({ filters, ...props } = {}, locale = "en") {
    const element = h(OrdersFilters, {
        filters: { page: 1, limit: 10, sort: "desc", sortBy: "createdAt", ...filters },
        searchInput: "",
        hasActiveFilters: false,
        isDriversError: false,
        drivers,
        timeZone,
        ...props,
    });
    return renderToStaticMarkup(h(NextIntlClientProvider, { locale, messages: messages(locale), timeZone: "UTC" }, element));
}

test("today is the restaurant's day, not the computer's", () => {
    const now = new Date("2026-06-26T22:30:00Z");
    assert.equal(getToday("Africa/Cairo", now), "2026-06-27");
    assert.equal(getToday("America/New_York", now), "2026-06-26");
});

test("the timezone and currency come from the restaurant's settings", async () => {
    assert.deepEqual(await getRestaurantSettings(), { timeZone: "Africa/Cairo", currency: "EGP" });
    await prisma.restaurantSettings.create({ data: { id: "restaurant", nameAr: "البيضا", timezone: "Asia/Dubai", currency: "AED" } });
    assert.deepEqual(await getRestaurantSettings(), { timeZone: "Asia/Dubai", currency: "AED" });
    await prisma.restaurantSettings.deleteMany();
});

test("only active staff with orders.view open the page", async () => {
    const openOrders = () => getAdmin("orders.view");
    const goesTo = (headers, href) => assert.rejects(run(headers, openOrders), (error) => error.href === href);
    await goesTo({}, "/sign-in");
    await goesTo({ cookie: "better-auth.session_token=made-up" }, "/session-expired");
    for (const data of [{}, { role: "driver" }, { role: "admin", banned: true }, { role: "admin", archivedAt: new Date() }]) {
        await goesTo((await signUp(data)).cookie, "/not-allowed");
    }
    await goesTo((await signUp({ role: "menu_manager" })).cookie, "/admin/menu");
    await goesTo((await signUp({ role: "accountant" })).cookie, "/admin/overview");
    for (const role of ["admin", "manager", "cashier"]) {
        const staff = await signUp({ role });
        assert.deepEqual(await run(staff.cookie, openOrders), { id: staff.id, role });
    }
});

test("every field has a label and starts with everything", () => {
    for (const [locale, texts] of [
        ["en", ["Search", "Status", "Date", "Driver", "All statuses", "All dates", "All drivers", "All customers", "Guest", "Registered"]],
        ["ar", ["البحث", "الحالة", "التاريخ", "المندوب", "كل الحالات", "كل التواريخ", "جميع المندوبين", "كل العملاء", "ضيف", "مسجل"]],
    ]) {
        const html = render({}, locale);
        for (const text of texts) assert.ok(html.includes(text), text);
        for (const [, id] of html.matchAll(/<label[^>]* for="([^"]+)"/g)) assert.ok(html.includes(` id="${id}"`), id);
        assert.equal(html.match(/<label/g).length, 5);
    }
    assert.ok(!render().includes("Clear filters"));
});

test("every order status has a name in both languages", () => {
    for (const status of Object.values(OrderStatus)) {
        for (const locale of ["ar", "en"]) {
            assert.ok(render({ filters: { status } }, locale).includes(messages(locale).OrderStatus[status]));
        }
    }
});

test("the date is written in the page's language and never moves by a day", () => {
    const today = getToday(timeZone);
    assert.ok(render({ filters: { date: today } }).includes("Today · "));
    assert.ok(render({ filters: { date: today } }, "ar").includes("اليوم · "));
    assert.ok(render({ filters: { date: "2020-06-27" } }).includes("June 27, 2020"));
    assert.ok(render({ filters: { date: "2020-06-27" } }, "ar").includes("٢٧ يونيو ٢٠٢٠"));
});

test("the chosen driver stays visible while loading, after an error and when missing", () => {
    const show = (driverId, props) => render({ filters: { driverId }, ...props });
    assert.ok(show("d2").includes("Tarek"));
    assert.ok(show("unassigned").includes("Unassigned"));
    assert.ok(show("gone").includes("Unknown driver"));

    const loading = show("d2", { drivers: undefined });
    assert.ok(loading.includes("Loading drivers…") && loading.includes('aria-busy="true"'));

    const failed = show("d2", { drivers: undefined, isDriversError: true });
    assert.ok(failed.includes("Unknown driver") && failed.includes('role="alert"') && failed.includes("Try again"));
    // The old list still works when only a refresh failed
    assert.ok(!show("d2", { isDriversError: true }).includes('role="alert"'));
});

test("drivers with the same name show their number", () => {
    assert.deepEqual(drivers.map((driver) => hasSameName(drivers, driver)), [true, false, true]);
    assert.ok(render({ filters: { driverId: "d1" } }).includes("Karim (no. 1)"));
});

test("filters can be cleared, also while a search is still waiting", () => {
    assert.ok(render({ hasActiveFilters: true }).includes("Clear filters"));
    const typing = render({ searchInput: "#1042" });
    assert.ok(typing.includes("Clear filters") && typing.includes("Clear search") && typing.includes('dir="auto"'));
});
