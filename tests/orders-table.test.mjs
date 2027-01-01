import assert from "node:assert/strict";
import fs from "node:fs";
// Load the store shim before Node installs the TypeScript hooks.
import "@tanstack/react-table";
import { after, test } from "node:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, stop } from "./setup.mjs";

const page = "app/[locale]/(admin)/admin/orders";
const { OrdersTable } = await load(`${page}/_components/orders-table.tsx`);
const { useOrdersColumns } = await load(`${page}/_components/orders-columns.tsx`);
const { OrdersManagement } = await load(`${page}/_components/orders-management.tsx`);
const { movePagination } = await load(`${page}/_utils/orders-table.utils.ts`);
const { adminOrdersKeys } = await load("features/admin-orders/_utils/admin-orders-query.utils.ts");
const { OrderStatus } = await load("../generated/prisma/enums.ts");

after(() => stop({ $disconnect() {} }));

const messages = (locale) => JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)));
const intl = (locale, element) =>
    renderToStaticMarkup(h(NextIntlClientProvider, { locale, messages: messages(locale), timeZone: "UTC" }, element));

const order = {
    id: "order-1",
    number: 1042,
    customerName: "نور أحمد",
    customerPhone: "01012345678",
    total: "164.00",
    paymentMethod: "CASH_ON_DELIVERY",
    paymentStatus: "UNPAID",
    deliveryAddress: "المعادي، شارع ٩",
    driver: { id: "d1", number: 1, name: "Karim Hassan" },
    status: "PENDING",
    createdAt: "2026-06-27T22:26:00.000Z",
};
const pagination = { page: 1, limit: 10, total: 27, totalPages: 3, hasNextPage: true, hasPreviousPage: false };
const settings = { timeZone: "Africa/Cairo", currency: "EGP" };
const render = (props, locale = "ar") =>
    intl(
        locale,
        h(OrdersTable, {
            orders: [order],
            pagination,
            onPageChange() {},
            sorting: { id: "createdAt", desc: true },
            onSortingChange() {},
            hasActiveFilters: false,
            isLoading: false,
            isFetching: false,
            isError: false,
            onRetry() {},
            ...settings,
            ...props,
        }),
    );
const texts = (html, tag) =>
    [...html.matchAll(new RegExp(`<${tag} .*?</${tag}>`, "g"))].map(([cell]) => cell.replace(/<[^>]+>/g, "").trim());
const cells = (data, locale) => texts(render({ orders: [{ ...order, ...data }] }, locale), "td");

test("ten columns in the order of the design, in both languages", () => {
    assert.deepEqual(texts(render(), "th"), [
        "رقم الطلب", "العميل", "الهاتف", "الإجمالي", "الدفع", "عنوان التوصيل", "المندوب", "الحالة", "وقت الإنشاء", "الإجراءات",
    ]);
    assert.deepEqual(texts(render({}, "en"), "th"), [
        "Order", "Customer", "Phone", "Total", "Payment", "Delivery address", "Driver", "Status", "Created", "Actions",
    ]);
});

test("a row shows the order", () => {
    const arabic = cells();
    assert.deepEqual(arabic.slice(0, 8), [
        "#1042", "نور أحمد", "01012345678", "164 ج.م", "نقدي", "المعادي، شارع ٩", "Karim Hassan", "بانتظار التأكيد",
    ]);
    assert.deepEqual(cells({}, "en").slice(3, 5), ["EGP 164", "Cash"]);
    const html = render();
    for (const text of ["#1042", "01012345678"]) assert.match(html, new RegExp(`<span dir="ltr"[^>]*>${text}`));
    // The full address is there even when it's cut
    assert.ok(html.includes('title="المعادي، شارع ٩"'));
});

test("money keeps its piasters", () => {
    for (const [total, expected] of [["164.50", "EGP 164.50"], ["1234567.05", "EGP 1,234,567.05"], ["9999999999.99", "EGP 9,999,999,999.99"], ["0.00", "EGP 0"]]) {
        assert.equal(cells({ total }, "en")[3], expected);
    }
    assert.ok(render({ currency: "AED" }).includes("164 AED"));
});

test("no address and no driver show a dash", () => {
    const row = cells({ deliveryAddress: null, driver: null });
    assert.deepEqual([row[5], row[6]], ["—", "—"]);
});

test("the time is the restaurant's, with the full date for hover and screen readers", () => {
    const html = render({}, "en");
    assert.ok(html.includes('dateTime="2026-06-27T22:26:00.000Z"') && html.includes(">01:26</span>"));
    assert.match(html, /title="Sunday, June 28, 2026[^"]*1:26/);
    assert.ok(render({ timeZone: "UTC" }).includes(">22:26</span>"));
});

test("every status has its name and color", () => {
    const colors = {
        PENDING: "warning", IN_PROGRESS: "info", OUT_FOR_DELIVERY: "info", DELIVERED: "success",
        FAILED_DELIVERY: "error", REJECTED: "error", CANCELLED: "error",
    };
    assert.deepEqual(Object.keys(colors).sort(), Object.values(OrderStatus).sort());
    for (const [status, color] of Object.entries(colors)) {
        for (const locale of ["ar", "en"]) {
            const html = render({ orders: [{ ...order, status }] }, locale);
            assert.ok(html.includes(`bg-${color}-surface`) && html.includes(messages(locale).OrderStatus[status]), status);
        }
    }
});

test("the view button only works when something can open the order", () => {
    const button = (props) => render(props, "en").match(/<button[^>]*View order #1042[^>]*>/)[0];
    assert.match(button(), / disabled=/);
    assert.ok(render({}, "en").includes("Order details aren&#x27;t available yet"));
    assert.doesNotMatch(button({ onViewOrder() {} }), / disabled=/);
    assert.ok(!render({ onViewOrder() {} }, "en").includes("available yet"));
});

test("only the columns the API can sort by are sortable", () => {
    const seen = [];
    function Page() {
        seen.push(useOrdersColumns(settings));
        return null;
    }
    intl("en", h(Page));
    const sortable = seen[0].filter(({ enableSorting }) => enableSorting);
    assert.deepEqual(sortable.map(({ id, accessorKey }) => id ?? accessorKey), ["number", "total", "createdAt"]);
    const headers = render().match(/<th .*?<\/th>/g);
    assert.deepEqual(headers.map((header) => header.includes("<button")), [true, false, false, true, false, false, false, false, true, false]);
    assert.ok(headers[8].includes('aria-sort="descending"'));
});

test("the empty message says why", () => {
    const empty = { orders: [], pagination: { ...pagination, total: 0, totalPages: 0, hasNextPage: false } };
    assert.ok(render(empty).includes("لا توجد طلبات حتى الآن"));
    assert.ok(render({ ...empty, hasActiveFilters: true }).includes("لا توجد طلبات مطابقة للفلاتر المحددة"));
    assert.ok(render({ ...empty, hasActiveFilters: true }, "en").includes("No orders match the selected filters."));
    const tooFar = render({ orders: [], pagination: { ...pagination, page: 9, hasNextPage: false, hasPreviousPage: true } });
    assert.ok(tooFar.includes("لا توجد طلبات في هذه الصفحة") && tooFar.includes("السابق"));
});

test("loading and errors", () => {
    const loading = render({ orders: undefined, pagination: undefined, isLoading: true });
    assert.ok(loading.includes("رقم الطلب") && loading.includes('data-slot="skeleton"') && !loading.includes("لا توجد"));
    const error = render({ orders: undefined, pagination: undefined, isError: true });
    assert.ok(error.includes("تعذّر تحميل الطلبات") && error.includes("حاول مرة أخرى") && !error.includes("لا توجد"));
});

test("the pagination follows the page that is loading", () => {
    assert.deepEqual(movePagination(pagination, 2), { ...pagination, page: 2, hasPreviousPage: true });
    assert.deepEqual(movePagination(pagination, 3), { ...pagination, page: 3, hasNextPage: false, hasPreviousPage: true });
});

test("the page shows the orders of the filters in the URL, in the server's order", () => {
    const client = new QueryClient();
    const filters = { page: 2, limit: 10, sort: "asc", sortBy: "total", status: "PENDING" };
    const data = [{ ...order, id: "b", number: 7 }, { ...order, id: "a", number: 9 }, { ...order, id: "c", number: 8 }];
    client.setQueryData(adminOrdersKeys.list("admin-1", filters), {
        success: true, data, pagination: { ...pagination, page: 2, hasPreviousPage: true },
    });
    const open = (searchParams) =>
        intl("en", h(QueryClientProvider, { client }, h(NuqsTestingAdapter, { searchParams }, h(OrdersManagement, { userId: "admin-1", ...settings }))));

    const html = open("?page=2&sort=asc&sortBy=total&status=PENDING");
    assert.deepEqual(texts(html, "tr").slice(1).map((row) => row.slice(0, 2)), ["#7", "#9", "#8"]);
    assert.ok(html.includes("Page 2 of 3 · 27 results") && html.includes('aria-sort="ascending"'));
    // Other filters never borrow these rows
    assert.ok(!open("?page=2&status=DELIVERED").includes("#7"));
    client.clear();
});
