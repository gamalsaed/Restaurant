import assert from "node:assert/strict";
import fs from "node:fs";
import { after, test } from "node:test";
import { createColumnHelper } from "@tanstack/react-table";
import { NextIntlClientProvider } from "next-intl";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, stop } from "./setup.mjs";

const { DataTable } = await load("shared/components/data-table/data-table.tsx");

after(() => stop({ $disconnect() {} }));

const messages = (locale) => JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)));

const order = createColumnHelper();
const orders = {
    data: [
        { number: 1042, total: "9.50", customer: { name: "نور" } },
        { number: 1041, total: "164.00", customer: { name: "Omar" } },
    ],
    getRowId: (row) => String(row.number),
    columns: order.columns([
        order.accessor("number", { header: "Number", enableSorting: true, cell: (cell) => h("b", null, `#${cell.getValue()}`) }),
        order.accessor((row) => row.customer.name, { id: "customer", header: "Customer" }),
        order.accessor("total", { header: "Total", meta: { className: "w-40 text-end" } }),
        order.display({ id: "actions", header: "Actions", cell: ({ row }) => h("button", null, `Open ${row.original.number}`) }),
    ]),
};

const customer = createColumnHelper();
const customers = {
    data: [{ email: "a@example.com", active: true }],
    getRowId: (row) => row.email,
    columns: customer.columns([
        customer.accessor("email", { header: "Email" }),
        customer.accessor("active", { header: "Active", cell: (cell) => (cell.getValue() ? "Yes" : "No") }),
    ]),
};

const render = (props, locale = "en") =>
    renderToStaticMarkup(
        h(NextIntlClientProvider, { locale, messages: messages(locale), timeZone: "UTC" }, h(DataTable, props)),
    );
const count = (html, text) => html.split(text).length - 1;
const page = (data) => ({
    onPageChange() {},
    pagination: { page: 1, limit: 10, total: 27, totalPages: 3, hasNextPage: true, hasPreviousPage: false, ...data },
});
// Previous, then next
const disabled = (html) => {
    const tags = [...html.split("<nav")[1].matchAll(/<button[^>]*>/g)].map(([tag]) => / disabled=/.test(tag));
    return [tags[0], tags.at(-1)];
};
// What stands between them. Brackets: the current page, ~: hidden on a phone
const pages = (html) =>
    html.split("<nav")[1].match(/<li.*?<\/li>/g).slice(1, -1).map((item) => {
        const text = item.includes("ellipsis") ? "…" : item.match(/<\/span>(\d+)</)[1];
        return (item.startsWith('<li data-slot="pagination-item" class="max-sm:hidden') ? "~" : "") + (item.includes("aria-current") ? `[${text}]` : text);
    }).join(" ");

test("different row types show their own columns and cells", () => {
    const html = render(orders);
    assert.equal(count(html, "<th "), 4);
    assert.equal(count(html, 'data-slot="table-cell"'), 8);
    for (const text of ["<b>#1042</b>", "نور", "Open 1041"]) assert.ok(html.includes(text), text);
    assert.ok(render(customers).includes("a@example.com"));
    assert.ok(render(customers).includes("Yes"));
});

test("rows stay in the server's order, whatever the sorting and page are", () => {
    const sorting = { id: "number", desc: false };
    const html = render({ ...orders, sorting, onSortingChange() {}, ...page({ page: 3, limit: 1 }) });
    assert.ok(html.indexOf("#1042") > 0 && html.indexOf("#1042") < html.indexOf("#1041"));
});

test("only columns that allow sorting get a button, and only when someone listens", () => {
    const html = render({ ...orders, sorting: { id: "number", desc: true }, onSortingChange() {} });
    const headers = html.match(/<th .*?<\/th>/g);
    assert.deepEqual(headers.map((header) => header.includes("<button")), [true, false, false, false]);
    assert.ok(headers[0].includes('aria-sort="descending"'));
    assert.equal(count(render(orders).split("<tbody")[0], "<button"), 0);
});

test("the first load keeps the headers and fills every column with a skeleton", () => {
    const html = render({ ...orders, data: undefined, isLoading: true, skeletonRows: 3 });
    assert.equal(count(html, "<th "), 4);
    assert.equal(count(html, 'data-slot="skeleton"'), 12);
    assert.ok(html.includes('aria-busy="true"') && html.includes("Loading…"));
    assert.ok(!html.includes("No results found"));
});

test("a background refresh keeps the rows", () => {
    const html = render({ ...orders, isFetching: true });
    assert.ok(html.includes("#1042") && html.includes('aria-busy="true"'));
    assert.equal(count(html, 'data-slot="skeleton"'), 0);
});

test("empty and error messages fill the width and can be changed", () => {
    const empty = render({ ...orders, data: [] });
    assert.ok(empty.includes('colSpan="4"') && empty.includes("No results found"));
    assert.ok(render({ ...customers, data: [], emptyMessage: "No customers" }).includes("No customers"));

    const error = render({ ...customers, data: undefined, isError: true, onRetry() {} });
    assert.ok(error.includes('colSpan="2"') && error.includes('role="alert"') && error.includes("Try again"));
    assert.ok(!error.includes("No results found"));
    assert.ok(!render({ ...customers, data: undefined, isError: true }).includes("Try again"));

    const failedRefresh = render({ ...orders, isError: true });
    assert.ok(failedRefresh.includes('role="alert"') && failedRefresh.includes("#1042"));
});

test("the current page is shown with the pages around it, and the first and last one", () => {
    const show = (page, totalPages) => pages(render({ ...orders, onPageChange() {}, pagination: { page, limit: 10, total: 500, totalPages, hasNextPage: page < totalPages, hasPreviousPage: page > 1 } }));
    assert.equal(show(1, 1), "[1]");
    assert.equal(show(2, 2), "1 [2]");
    assert.equal(show(1, 3), "[1] 2 3");
    assert.equal(show(1, 4), "[1] 2 3 ~4");
    assert.equal(show(1, 20), "[1] 2 3 ~… ~20");
    assert.equal(show(10, 20), "~1 ~… 9 [10] 11 ~… ~20");
    assert.equal(show(20, 20), "~1 ~… 18 19 [20]");
    // An old link to a page that is gone
    assert.equal(show(30, 20), "~1 ~… 18 19 20");
});

test("pagination follows the server", () => {
    const show = (data, locale) => render({ ...orders, ...page(data) }, locale);
    assert.deepEqual(disabled(show()), [true, false]);
    assert.deepEqual(disabled(show({ page: 2, hasPreviousPage: true })), [false, false]);
    assert.deepEqual(disabled(show({ page: 3, hasNextPage: false, hasPreviousPage: true })), [false, true]);
    assert.deepEqual(disabled(show({ total: 2, totalPages: 1, hasNextPage: false })), [true, true]);
    assert.ok(show().includes("Page 1 of 3 · 27 results"));
    assert.ok(!show({ total: 0, totalPages: 0, hasNextPage: false }).includes("<nav"));
    assert.ok(!render(orders).includes("<nav"));

    const arabic = show({}, "ar");
    for (const text of ["عرض الصفحة", "السابق", "التالي"]) assert.ok(arabic.includes(text), text);
});
