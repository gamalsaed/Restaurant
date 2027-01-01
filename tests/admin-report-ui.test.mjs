import assert from "node:assert/strict";
import fs from "node:fs";
import { after, test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, stop } from "./setup.mjs";

const folder = "app/[locale]/(admin)/admin/reports";
const { ReportView } = await load(`${folder}/_components/report-view.tsx`);
const { ReportFilters } = await load(`${folder}/_components/report-filters.tsx`);
const { ExportPreview } = await load(`${folder}/_components/export-preview.tsx`);
const { default: ReportsError } = await load(`${folder}/error.tsx`);
const { AdminBreadcrumbs } = await load("app/[locale]/(admin)/_components/admin-breadcrumbs.tsx");
const { DayCalendar } = await load("app/[locale]/(admin)/_components/day-calendar.tsx");
const { buildReportPageSchema } = await load("shared/_schemas/admin-report.schema.ts");
const { getReportRanges } = await load("shared/_utils/admin-report.utils.ts");

after(() => stop({ $disconnect() {} }));

const messages = (locale) => JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)));
const render = (element, locale = "ar") =>
    renderToStaticMarkup(
        h(NextIntlClientProvider, { locale, messages: messages(locale), timeZone: "UTC", onError: (error) => { throw error; } }, element),
    );
const getText = (html) => html.replace(/<[^>]+>/g, " ").replaceAll("&#x27;", "'").replace(/\s+/g, " ").trim();

const today = "2026-06-24";
const report = {
    date: today,
    period: "week",
    ranges: getReportRanges(today),
    timeZone: "Africa/Cairo",
    currency: "EGP",
    generatedAt: "2026-06-24T11:30:00.000Z",
    sales: { day: "100.00", week: "1250.50", month: "20000.00" },
    discounts: { day: "0.00", week: "49.50", month: "300.00" },
    undatedOrders: 0,
    categories: [{ name: "مشويات", total: "1000.00" }, { name: null, total: "250.50" }],
    products: [{ id: "p1", nameAr: "كفتة", nameEn: "Kofta", orders: 2 }, { id: null, nameAr: "محذوف", nameEn: null, orders: 1 }],
    recentOrders: [{ number: 2001, total: "115.00", deliveredAt: "2026-06-24T10:00:00.000Z" }],
    statuses: ["DELIVERED", "OUT_FOR_DELIVERY", "IN_PROGRESS", "PENDING", "FAILED_DELIVERY"].map((status, orders) => ({ status, orders })),
    failures: [{ reason: "NO_ANSWER", orders: 3 }, { reason: "WRONG_ADDRESS", orders: 0 }, { reason: "OTHER", orders: 1 }],
    drivers: { total: 1, list: [{ id: "d1", number: 7, name: "كريم حسن", completed: 12, failed: 2 }] },
};
const view = (data, locale, day = today, canOpenOrders = true) =>
    render(h(ReportView, { report: { ...report, ...data }, today: day, canOpenOrders }), locale);

test("the page shows every figure in both languages", () => {
    const ar = getText(view());
    for (const text of [
        "مبيعات اليوم 100 ج.م · مكتمل فقط", "مبيعات الأسبوع 1,250.50", "مبيعات الشهر 20,000",
        "مشويات 1,000 ج.م", "باقي الأقسام 250.50 ج.م", "كفتة طلبان", "محذوف طلب واحد", "#2001", "115 ج.م",
        "تم التسليم لا طلبات", "تعذر التسليم 4 طلبات", "العميل لا يرد 3 طلبات", "كريم حسن (رقم 7) مكتمل 12 تعذر 2",
        "وليست النقدية المحصّلة", "خصومات الكوبونات: 49.50 ج.م", "قبل خصم الكوبونات",
    ]) assert.ok(ar.includes(text), text);

    const en = getText(view({}, "en"));
    for (const text of [
        "Today's sales 100 EGP · completed only", "This week's sales 1,250.50", "Other categories EGP 250.50",
        // Only an Arabic name is saved for a category, and for some products
        "مشويات EGP 1,000", "Kofta 2 orders", "محذوف 1 order", "Wrong address 0 orders",
        "كريم حسن (no. 7) Completed 12 Failed 2", "not the cash collected",
        // 10:00 UTC is 1 PM in Cairo, and 11:30 is 2:30 PM
        "1:00 PM", "2:30 PM",
    ]) assert.ok(en.includes(text), text);
});

test("the orders link filters by status only", () => {
    assert.ok(view().includes('href="/admin/orders?status=DELIVERED"'));
    // The accountant can't open them
    assert.ok(!view({}, "ar", today, false).includes("/admin/orders"));
});

test("an older day isn't called today", () => {
    const text = getText(view({}, "en", "2026-08-10"));
    assert.ok(text.includes("Sales on June 24, 2026") && text.includes("Sales in June 2026"));
    assert.ok(!text.includes("Today's") && !text.includes("This week's") && !text.includes("This month's"));
});

test("missing data, zero sales and an empty period look different", () => {
    const missing = getText(view({ sales: null, discounts: null, categories: [], products: [], recentOrders: [], failures: null, drivers: null }));
    assert.ok(missing.includes("بيانات التسليم غير متاحة بعد") && missing.includes("مبيعات اليوم غير متاح بعد"));
    assert.equal(missing.split("غير متاح بعد").length - 1, 8);

    const zero = getText(view({
        sales: { day: "0.00", week: "0.00", month: "0.00" },
        categories: [], products: [], recentOrders: [], drivers: { total: 0, list: [] },
    }));
    assert.ok(zero.includes("مبيعات اليوم 0 ج.م") && !zero.includes("غير متاح"));
    assert.equal(zero.split("لا توجد بيانات في هذه الفترة").length - 1, 4);
});

test("completed orders without a time and drivers left out are mentioned", () => {
    assert.ok(getText(view({ undatedOrders: 2 }, "en")).includes("2 completed orders have no delivery time, so sales don't include them."));
    assert.ok(getText(view({ undatedOrders: 1 })).includes("لا تشمل طلبًا مكتملًا واحدًا بدون وقت تسليم"));
    assert.ok(getText(view({ drivers: { ...report.drivers, total: 14 } }, "en")).includes("Top 1 of 14 drivers"));
});

test("the driver order is explained with a short list and with a cut one", () => {
    const cut = { drivers: { ...report.drivers, total: 14 } };
    for (const [data, locale, text] of [
        [{}, "ar", "المحاولات المنتهية في الفترة. الترتيب: الأكثر اكتمالًا، ثم الأقل تعذرًا، ثم رقم المندوب الأصغر"],
        [cut, "ar", "أول 1 من أصل 14. الترتيب: الأكثر اكتمالًا، ثم الأقل تعذرًا، ثم رقم المندوب الأصغر"],
        [{}, "en", "Attempts that ended in the period, by most completed, then fewest failed, then lowest driver number"],
        [cut, "en", "Top 1 of 14 drivers, by most completed, then fewest failed, then lowest driver number"],
    ]) assert.ok(getText(view(data, locale)).includes(text), text);
});

test("a bad link falls back without losing the part that is right", () => {
    const parse = (params) => buildReportPageSchema(today).parse(params);
    const defaults = { date: today, period: "week" };
    assert.deepEqual(parse({}), defaults);
    assert.deepEqual(parse({ date: "2026-06-25", period: "month" }), { date: today, period: "month" });
    assert.deepEqual(parse({ date: "2026-06-01", period: ["day", "week"] }), { date: "2026-06-01", period: "week" });
    assert.deepEqual(parse({ date: "", period: "x", role: "admin" }), defaults);
});

test("the filters keep the day and mark the chosen period", () => {
    const html = render(h(ReportFilters, { date: "2026-06-01", period: "month", today }));
    for (const period of ["day", "week", "month"]) {
        assert.ok(html.includes(`href="/admin/reports?date=2026-06-01&amp;period=${period}"`));
    }
    assert.match(html, /<a[^>]*period=month[^>]*aria-current="true"/);
    assert.equal(html.split("aria-current").length - 1, 1);
    assert.match(html, /<label[^>]*for="report-date"/);
    assert.ok(getText(html).includes("1 يونيو 2026"));
});

test("the calendar follows the language and closes the days after today", () => {
    const calendar = (props, locale) => render(h(DayCalendar, { value: "2026-06-01", today, onChange() {}, ...props }), locale);
    const isClosed = (html, day) => new RegExp(`<td[^>]*data-day="${day}"[^>]*data-disabled="true"`).test(html);

    const ar = calendar({ min: "2000-01-01", max: today });
    assert.ok(ar.includes('dir="rtl"') && getText(ar).includes("يونيو 2026"));
    assert.match(ar, /<td[^>]*aria-selected="true"[^>]*data-day="2026-06-01"/);
    assert.match(ar, /<td[^>]*data-day="2026-06-24"[^>]*data-today="true"/);
    assert.deepEqual(["2026-06-23", today, "2026-06-25"].map((day) => isClosed(ar, day)), [false, false, true]);

    const emptyEnd = calendar({ value: "", min: today });
    assert.ok(getText(emptyEnd).includes("يونيو 2026"));
    assert.doesNotMatch(emptyEnd, /aria-selected="true"/);
    assert.ok(isClosed(emptyEnd, "2026-06-23") && !isClosed(emptyEnd, today));

    // The orders filter has no limits, and Arabic numbers
    const orders = calendar({ numerals: "arab" });
    assert.ok(getText(orders).includes("٢٤") && !isClosed(orders, "2026-06-25"));

    const en = calendar({}, "en");
    assert.ok(en.includes('dir="ltr"') && getText(en).includes("June 2026 Su Mo Tu"));
});

test("the export page names the period and goes back to the same report", () => {
    const element = h(ExportPreview, { date: today, period: "week" });
    const html = render(element, "en");
    assert.match(getText(html), /Weekly · June 21 – 27, 2026 .*CSV .*no customer data.* Download file Back to reports/);
    assert.ok(html.includes('href="/admin/reports?date=2026-06-24&amp;period=week"'));
    assert.ok(getText(render(element)).includes("تحميل الملف عودة للتقارير"));
    // The page can show ten drivers only, the file has them all
    assert.ok(getText(html).includes("with every driver even when the page shows only the top 10"));
    assert.ok(getText(render(element)).includes("مع كل المندوبين حتى لو عرضت الصفحة أول 10 فقط"));
});

test("the export page has its own name in the breadcrumb, and the error page can try again", () => {
    globalThis.testPathname = "/admin/reports/export";
    assert.ok(getText(render(h(AdminBreadcrumbs), "en")).endsWith("Reports Export sales report"));
    assert.ok(getText(render(h(ReportsError, { error: null, retry() {} }))).includes("حاول مرة أخرى"));
});

test("both languages have the same report messages", () => {
    const getKeys = (value, path = "") =>
        typeof value === "string" ? [path] : Object.entries(value).flatMap(([key, inner]) => getKeys(inner, `${path}.${key}`));
    assert.deepEqual(getKeys(messages("ar").Admin.Reports), getKeys(messages("en").Admin.Reports));
});
