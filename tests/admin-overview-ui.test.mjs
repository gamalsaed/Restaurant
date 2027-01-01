import assert from "node:assert/strict";
import fs from "node:fs";
import { after, test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, stop } from "./setup.mjs";

const { OverviewView } = await load("app/[locale]/(admin)/admin/overview/_components/overview-view.tsx");
const { compare } = await load("app/[locale]/(admin)/admin/overview/_utils/overview.utils.ts");
const { ReportFilters } = await load("app/[locale]/(admin)/admin/reports/_components/report-filters.tsx");
const { AdminBreadcrumbs } = await load("app/[locale]/(admin)/_components/admin-breadcrumbs.tsx");
const { getDays, getReportRanges } = await load("shared/_utils/admin-report.utils.ts");

after(() => stop({ $disconnect() {} }));

const messages = (locale) => JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)));
const render = (element, locale = "ar") =>
    renderToStaticMarkup(
        h(NextIntlClientProvider, { locale, messages: messages(locale), timeZone: "UTC", onError: (error) => { throw error; } }, element),
    );
const getText = (html) => html.replace(/<[^>]+>/g, " ").replaceAll("&#x27;", "'").replace(/\s+/g, " ").trim();

const today = "2026-06-24";
const ranges = getReportRanges(today);
const report = {
    date: today, period: "week", ranges, timeZone: "Africa/Cairo", currency: "EGP",
    generatedAt: "2026-06-24T11:30:00.000Z",
    sales: { day: "0.00", week: "300.00", month: "300.00" }, discounts: { day: "0.00", week: "25.00", month: "25.00" },
    undatedOrders: 0, categories: [], products: [], recentOrders: [], statuses: [], failures: [],
    drivers: { total: 0, list: [] },
};
const overview = {
    report,
    delivered: { sales: "300.00", orders: 2, average: "150.00" },
    previousDelivered: { sales: "200.00", orders: 4, average: "50.00" },
    incoming: ["PENDING", "IN_PROGRESS", "OUT_FOR_DELIVERY", "DELIVERED", "FAILED_DELIVERY", "REJECTED", "CANCELLED"]
        .map((status) => ({ status, orders: 1 })),
    previousIncoming: 7,
    days: getDays(ranges.week).map((date) => ({ date, sales: date === "2026-06-22" ? "300.00" : "0.00", orders: date === "2026-06-22" ? 2 : 0 })),
};
const view = (data, locale, canOpenOrders = true) =>
    render(h(OverviewView, { overview: { ...overview, ...data }, today, canOpenOrders }), locale);

test("a percentage needs something to divide by", () => {
    assert.deepEqual(compare(150, 100), { change: "up", percent: 50 });
    assert.deepEqual(compare(0, 100), { change: "down", percent: 100 });
    assert.deepEqual(compare(1, 3), { change: "down", percent: 66.7 });
    assert.deepEqual(compare(5, 5), { change: "same", percent: 0 });
    assert.deepEqual(compare(5, 0), { change: "wasZero", percent: 0 });
    assert.deepEqual(compare(5, null), { change: "noAverage", percent: 0 });
    assert.deepEqual(compare(5, undefined), { change: "noRecords", percent: 0 });
});

test("the cards show each figure and its change in both languages", () => {
    const en = getText(view({}, "en"));
    for (const text of [
        "so far, compared with the same part of", "Sales EGP 300 Up 50% from EGP 200 Coupon discounts: EGP 25", "Incoming orders 7 About the same as before: 7",
        "Delivered orders 2 Down 50% from 4", "Average order value EGP 150 Up 200% from EGP 50", "Rejected 1 order", "Cancelled 1 order",
    ]) assert.ok(en.includes(text), text);

    const ar = getText(view());
    for (const text of ["حتى الآن، مقارنة بنفس الجزء من", "المبيعات 300 ج.م أعلى بنسبة 50%، وكانت 200 ج.م", "الطلبات المسلّمة 2 أقل بنسبة 50%، وكانت 4"]) {
        assert.ok(ar.includes(text), text);
    }
});

test("missing records, an empty period and no average look different", () => {
    const none = getText(view({ report: { ...report, sales: null, discounts: null, drivers: null }, previousDelivered: null, previousIncoming: null }, "en"));
    assert.ok(none.includes("Sales Not available yet") && none.includes("Average order value Not available yet"));
    assert.ok(none.includes("Incoming orders 7 No whole previous period to compare with"));

    const zero = { sales: "0.00", orders: 0, average: null };
    const empty = getText(view({
        delivered: zero, previousDelivered: zero, days: overview.days.map((day) => ({ ...day, sales: "0.00", orders: 0 })),
    }, "en"));
    assert.ok(empty.includes("Sales EGP 0 The previous period was zero"));
    assert.ok(empty.includes("Average order value No average"));
    assert.ok(empty.includes("without delivery fees No data in this period"));
});

test("the chart has the same numbers in a table, and a day to come isn't a zero", () => {
    const html = view({}, "en");
    const text = getText(html);
    assert.ok(text.includes("Best day: June 22 with EGP 300"));
    assert.ok(text.includes("June 22 EGP 300 2") && text.includes("June 24 EGP 0 0") && text.includes("June 25 Not yet —"));
    assert.equal(html.match(/<th[^>]*scope="row"/g).length, 7);
    assert.ok(html.includes("height:100%"));
});

test("each status links to the selected period only with orders access", () => {
    for (const [period, dates] of [
        ["day", "date=2026-06-24"],
        ["week", "date=2026-06-21&amp;endDate=2026-06-27"],
        ["month", "date=2026-06-01&amp;endDate=2026-06-30"],
    ]) {
        const data = { report: { ...report, period } };
        const html = view(data);
        for (const { status } of overview.incoming) {
            assert.ok(html.includes(`href="/admin/orders?status=${status}&amp;${dates}"`));
        }
        assert.ok(!view(data, "ar", false).includes("/admin/orders"));
    }
});

test("the filters stay on the overview, and both pages have their own name", () => {
    const html = render(h(ReportFilters, { date: today, period: "week", today, path: "/admin/overview" }));
    assert.ok(html.includes('href="/admin/overview?date=2026-06-24&amp;period=month"') && !html.includes("/admin/reports"));

    for (const [path, name] of [["/admin/overview", "Overview"], ["/admin", "Operations board"]]) {
        globalThis.testPathname = path;
        assert.ok(getText(render(h(AdminBreadcrumbs), "en")).endsWith(name), path);
    }
});

test("both languages have the same overview messages", () => {
    const getKeys = (value, path = "") =>
        typeof value === "string" ? [path] : Object.entries(value).flatMap(([key, inner]) => getKeys(inner, `${path}.${key}`));
    assert.deepEqual(getKeys(messages("ar").Admin.Overview), getKeys(messages("en").Admin.Overview));
});
