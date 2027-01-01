import assert from "node:assert/strict";
import fs from "node:fs";
import { after, afterEach, beforeEach, test } from "node:test";
import { environmentManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { load, stop } from "./setup.mjs";

const page = "app/[locale]/(admin)/admin/orders";
const { OrdersToolbar } = await load(`${page}/_components/orders-toolbar.tsx`);
const { OrdersManagement } = await load(`${page}/_components/orders-management.tsx`);
const { dateSortings, getDateSorting } = await load(`${page}/_utils/orders-toolbar.utils.ts`);
const { useOrdersFilters } = await load("features/admin-orders/_hooks/use-orders-filters.ts");
const { useAdminOrders } = await load("features/admin-orders/_hooks/use-admin-orders.ts");
const { adminOrdersKeys } = await load("features/admin-orders/_utils/admin-orders-query.utils.ts");

// The hooks draw nothing in these tests, so this is all React needs from a browser
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.window = globalThis;
globalThis.HTMLIFrameElement = class {};
globalThis.location = new URL("http://localhost/admin/orders");
const makeContainer = () => {
    const node = { nodeType: 1, tagName: "DIV", nodeName: "DIV", namespaceURI: "http://www.w3.org/1999/xhtml", addEventListener() {} };
    return Object.assign(node, { ownerDocument: { ...node, nodeType: 9 } });
};

const realFetch = globalThis.fetch;
let client;
let requests;
beforeEach(() => {
    client = new QueryClient();
    requests = [];
    // No test may reach a real server
    globalThis.fetch = async (url) => {
        requests.push(String(url));
        return Response.json({ success: true, data: [], pagination });
    };
});
afterEach(() => client.clear());
after(() => {
    globalThis.fetch = realFetch;
    return stop({ $disconnect() {} });
});

const pagination = { page: 1, limit: 10, total: 27, totalPages: 3, hasNextPage: true, hasPreviousPage: false };
const base = { page: 1, limit: 10, sort: "desc", sortBy: "createdAt" };
const messages = (locale) => JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)));
const intl = (locale, element) =>
    renderToStaticMarkup(h(NextIntlClientProvider, { locale, messages: messages(locale), timeZone: "UTC" }, element));
const getText = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const render = (props, locale = "en") =>
    intl(locale, h(OrdersToolbar, { total: 27, isLoading: false, sorting: dateSortings.newest, onSortingChange() {}, ...props }));

const renderPage = (searchParams = "", userId = "admin-1") =>
    intl("en", h(QueryClientProvider, { client }, h(NuqsTestingAdapter, { searchParams }, h(OrdersManagement, { userId, timeZone: "Africa/Cairo", currency: "EGP" }))));
const cache = (filters, data) => client.setQueryData(adminOrdersKeys.list("admin-1", { ...base, ...filters }), data);
// Only the toolbar, the table's pagination has a count of its own
const getToolbar = (html) => html.slice(html.indexOf("<h2"), html.indexOf("<table"));

test("the toolbar has a title, a count and a named sorting control in both languages", () => {
    assert.match(getText(render()), /^Current Orders · 27 orders Newest first/);
    assert.match(getText(render({}, "ar")), /^الطلبات الحالية · 27 نتيجة الأحدث أولًا/);
    assert.ok(render().includes('aria-label="Sort orders"') && render({}, "ar").includes('aria-label="ترتيب الطلبات"'));
});

test("the count follows each language's plurals, zero included", () => {
    const counts = {
        en: { 0: "0 orders", 1: "1 order", 2: "2 orders", 1234: "1,234 orders" },
        ar: { 0: "لا نتائج", 1: "نتيجة واحدة", 2: "نتيجتان", 7: "7 نتائج", 11: "11 نتيجة", 100: "100 نتيجة" },
    };
    for (const [locale, texts] of Object.entries(counts)) {
        for (const [total, text] of Object.entries(texts)) {
            assert.ok(getText(render({ total: Number(total) }, locale)).includes(`· ${text} `), text);
        }
    }
});

test("loading shows a skeleton and an error shows nothing, never a zero", () => {
    const loading = render({ total: undefined, isLoading: true });
    assert.ok(loading.includes('data-slot="skeleton"'));
    const failed = render({ total: undefined });
    assert.ok(!failed.includes('data-slot="skeleton"'));
    for (const html of [loading, failed]) assert.match(getText(html), /^Current Orders Newest first/);
});

test("the label always tells the real sorting", () => {
    for (const [id, desc, english, arabic] of [
        ["createdAt", true, "Newest first", "الأحدث أولًا"],
        ["createdAt", false, "Oldest first", "الأقدم أولًا"],
        ["total", true, "Total: highest first", "الإجمالي: الأعلى أولًا"],
        ["total", false, "Total: lowest first", "الإجمالي: الأقل أولًا"],
        ["number", true, "Order number: highest first", "رقم الطلب: الأكبر أولًا"],
        ["number", false, "Order number: lowest first", "رقم الطلب: الأصغر أولًا"],
    ]) {
        assert.ok(getText(render({ sorting: { id, desc } })).includes(english), english);
        assert.ok(getText(render({ sorting: { id, desc } }, "ar")).includes(arabic), arabic);
        assert.equal(getDateSorting({ id, desc }), id === "createdAt" ? (desc ? "newest" : "oldest") : null);
    }
});

test("the page counts all matching orders, not the rows it shows", () => {
    cache({ page: 2 }, { success: true, data: [], pagination: { ...pagination, page: 2 } });
    assert.match(getText(getToolbar(renderPage("?page=2"))), /· 27 orders/);
    cache({ status: "REJECTED" }, { success: true, data: [], pagination: { ...pagination, total: 0, totalPages: 0 } });
    assert.match(getText(getToolbar(renderPage("?status=REJECTED"))), /· 0 orders/);
    // Another account or another filter never borrows the count
    for (const html of [renderPage("?page=2", "admin-2"), renderPage("?status=PENDING")]) {
        assert.ok(getToolbar(html).includes('data-slot="skeleton"') && !getToolbar(html).includes("orders<"));
    }
});

test("the page doesn't count orders it couldn't load", async () => {
    const queryKey = adminOrdersKeys.list("admin-1", base);
    await client.prefetchQuery({ queryKey, queryFn: () => Promise.reject(new Error("failed")), retry: false });
    client.setDefaultOptions({ queries: { retryOnMount: false } });
    const html = renderPage();
    assert.ok(html.includes("We couldn&#x27;t load the orders"));
    assert.match(getText(getToolbar(html)), /^Current Orders Newest first/);
});

test("the toolbar and the table header show the same sorting from the URL", () => {
    for (const [url, label, ariaSort] of [
        ["", "Newest first", "descending"],
        ["?sort=asc", "Oldest first", "ascending"],
        ["?sortBy=total", "Total: highest first", "descending"],
        ["?sortBy=number&sort=asc", "Order number: lowest first", "ascending"],
    ]) {
        const html = renderPage(url);
        assert.ok(getText(getToolbar(html)).includes(label), label);
        assert.equal(html.match(/aria-sort="(\w+)"/)[1], ariaSort);
    }
});

test("the page loads orders, drivers and the oldest pending alert once each", () => {
    renderPage();
    assert.deepEqual(
        client.getQueryCache().getAll().map(({ queryKey }) => queryKey),
        [adminOrdersKeys.list("admin-1", base), adminOrdersKeys.deliveryOptions("admin-1"),
            adminOrdersKeys.list("admin-1", { ...base, limit: 1, sort: "asc", status: "PENDING" })],
    );
});

test("choosing a date sorting keeps the filters, goes to page 1 and asks once", async () => {
    environmentManager.setIsServer(() => false);
    const updates = [];
    let hook;
    function Page() {
        hook = useOrdersFilters();
        useAdminOrders({ userId: "admin-1", filters: hook.filters });
        return null;
    }
    const wait = (ms = 60) => act(() => new Promise((resolve) => setTimeout(resolve, ms)));
    const sortBy = async (sorting) => {
        requests = [];
        updates.length = 0;
        await act(async () => hook.setSorting(sorting));
        await wait();
    };
    const root = createRoot(makeContainer());
    await act(async () =>
        root.render(
            h(QueryClientProvider, { client }, h(NuqsTestingAdapter, {
                searchParams: "?page=3&limit=20&status=PENDING&sortBy=total",
                hasMemory: true,
                onUrlUpdate: (update) => updates.push(update),
            }, h(Page))),
        ),
    );
    await act(async () => hook.setSearchInput("Ahmed"));
    await wait(600);
    await act(async () => hook.setPage(2));
    await wait();

    await sortBy(dateSortings.oldest);
    assert.equal(getDateSorting(hook.sorting), "oldest");
    assert.deepEqual(requests, ["/api/admin/orders?page=1&limit=20&search=Ahmed&status=PENDING&sort=asc&sortBy=createdAt"]);
    assert.equal(updates.length, 1);
    assert.equal(updates[0].options.history, "push");
    assert.deepEqual(Object.fromEntries(updates[0].searchParams), { limit: "20", status: "PENDING", sort: "asc" });

    // The same choice again does nothing
    await sortBy(dateSortings.oldest);
    assert.deepEqual([requests, updates.map(({ queryString }) => queryString)], [[], []]);

    await sortBy(dateSortings.newest);
    assert.equal(getDateSorting(hook.sorting), "newest");
    assert.equal(requests.length, 1);
    await act(async () => root.unmount());
});
