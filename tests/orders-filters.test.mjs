import assert from "node:assert/strict";
import { after, afterEach, beforeEach, mock, test } from "node:test";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { act, createElement as h, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { load, stop } from "./setup.mjs";

const feature = "features/admin-orders";
const { useOrdersFilters } = await load(`${feature}/_hooks/use-orders-filters.ts`);
const { serializeAdminOrdersQuery } = await load(`${feature}/_utils/admin-orders-query.utils.ts`);
const { adminOrdersQuerySchema } = await load(`${feature}/_schemas/admin-orders.schema.ts`);

// The hook draws nothing, so this is all React needs from a browser
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.window = globalThis;
globalThis.HTMLIFrameElement = class {};
globalThis.location = new URL("http://localhost/admin/orders");
const makeContainer = () => {
    const node = { nodeType: 1, tagName: "DIV", nodeName: "DIV", namespaceURI: "http://www.w3.org/1999/xhtml", addEventListener() {} };
    return Object.assign(node, { ownerDocument: { ...node, nodeType: 9 } });
};

const defaults = { page: 1, limit: 10, sort: "desc", sortBy: "createdAt" };
let roots;
beforeEach(() => {
    roots = [];
    mock.timers.enable({ apis: ["setTimeout"] });
});
afterEach(async () => {
    mock.timers.reset();
    for (const root of roots) await act(async () => root.unmount());
});
after(() => stop({ $disconnect() {} }));

// Without the empty values, the way the API gets them
const clean = (filters) => JSON.parse(JSON.stringify(filters));

async function open(searchParams = "") {
    const updates = [];
    const renders = [];
    const root = createRoot(makeContainer());
    roots.push(root);
    function Page() {
        renders.push(useOrdersFilters());
        return null;
    }
    const show = (search) =>
        act(async () =>
            root.render(
                h(StrictMode, null, h(NuqsTestingAdapter, { searchParams: search, hasMemory: true, onUrlUpdate: (update) => updates.push(update) }, h(Page))),
            ),
        );
    await show(searchParams);
    const wait = (ms) => act(async () => mock.timers.tick(ms));
    return {
        updates,
        renders,
        wait,
        navigate: show,
        hook: () => renders.at(-1),
        filters: () => clean(renders.at(-1).filters),
        url: () => updates.at(-1)?.queryString,
        async run(action) {
            await act(async () => action(renders.at(-1)));
            await wait(1);
            await wait(1);
        },
    };
}

test("an empty URL gives the defaults", async () => {
    const page = await open();
    assert.deepEqual(page.filters(), defaults);
    assert.deepEqual(page.hook().sorting, { id: "createdAt", desc: true });
    assert.equal(page.hook().hasActiveFilters, false);
    assert.equal(page.hook().searchInput, "");
    assert.equal(page.updates.length, 0);
});

test("valid values are read from the URL", async () => {
    for (const status of adminOrdersQuerySchema.shape.status.unwrap().options) {
        assert.equal((await open(`?status=${status}`)).filters().status, status);
    }
    assert.equal((await open("?driverId=unassigned")).filters().driverId, "unassigned");
    assert.equal((await open("?date=2028-02-29")).filters().date, "2028-02-29");

    const page = await open("?page=2&limit=100&status=PENDING&driverId=abc&date=2026-12-29&sort=asc&sortBy=total");
    const expected = { page: 2, limit: 100, status: "PENDING", driverId: "abc", date: "2026-12-29", sort: "asc", sortBy: "total" };
    assert.deepEqual(page.filters(), expected);
    // The API reads back the same filters
    const query = new URLSearchParams(serializeAdminOrdersQuery(page.hook().filters));
    assert.deepEqual(adminOrdersQuerySchema.parse(Object.fromEntries(query)), expected);
});

test("bad values in the URL count as missing", async () => {
    const bad = [
        "page=2abc", "page=abc", "page=-1", "page=0", "page=1.5", "page=", "page=99999999999",
        "limit=abc", "limit=0", "limit=101", "limit=-5", "status=pending", "status=all", "status=toString",
        "driverId=", "driverId=all", "driverId=%00", `driverId=${"a".repeat(101)}`,
        "date=2026-02-30", "date=2026-13-01", "date=29-12-2026", "date=2026-12-29T00:00:00Z", "date=0000-01-01",
        "sort=up", "sortBy=customerName", "sortBy=constructor",
        // Fine alone, too big together
        "page=2147483647",
        // Search never comes from the URL
        "search=Ahmed",
    ];
    for (const query of bad) assert.deepEqual((await open(`?${query}`)).filters(), defaults, query);
});

test("orders keep a week across pages and drop its end when picking a day", async () => {
    const page = await open("?status=CANCELLED&date=2026-12-27&endDate=2027-01-02");
    await page.run((hook) => hook.setPage(2));
    assert.equal(page.filters().endDate, "2027-01-02");
    assert.match(serializeAdminOrdersQuery(page.hook().filters), /endDate=2027-01-02/);
    await page.run((hook) => hook.setDate("2026-12-27"));
    assert.equal(page.filters().endDate, undefined);
    assert.equal(page.filters().page, 1);
    assert.equal(page.filters().status, "CANCELLED");
});

test("changing a filter, the sorting or the page size goes back to page 1 in one update", async () => {
    const changes = [
        [(hook) => hook.setStatus("DELIVERED"), { status: "DELIVERED" }],
        [(hook) => hook.setDriverId("unassigned"), { driverId: "unassigned" }],
        [(hook) => hook.setDate("2026-12-30"), { date: "2026-12-30" }],
        [(hook) => hook.setLimit(25), { limit: 25 }],
        [(hook) => hook.setSorting({ id: "total", desc: false }), { sortBy: "total", sort: "asc" }],
        [(hook) => hook.setStatus(undefined), { status: undefined }],
        [(hook) => hook.setDriverId(undefined), { driverId: undefined }],
        [(hook) => hook.setDate(undefined), { date: undefined }],
    ];
    const start = { page: 3, limit: 20, status: "PENDING", driverId: "abc", date: "2026-12-29", sort: "asc", sortBy: "number" };
    for (const [change, expected] of changes) {
        const page = await open(start);
        const count = page.renders.length;
        await page.run(change);
        assert.deepEqual(page.filters(), clean({ ...start, ...expected, page: 1 }));
        assert.equal(page.updates.length, 1);
        assert.deepEqual(page.updates[0].options, { history: "push", scroll: false, shallow: true });
        // No render in between may ask for the new filter with the old page
        for (const { filters } of page.renders.slice(count)) {
            assert.ok(filters.page === 1 || serializeAdminOrdersQuery(filters) === serializeAdminOrdersQuery(start));
        }
    }
});

test("several changes at once are one update", async () => {
    const page = await open("?page=3");
    await page.run((hook) => {
        hook.setStatus("PENDING");
        hook.setDriverId("abc");
    });
    assert.deepEqual(page.updates.map(({ queryString }) => queryString), ["?status=PENDING&driverId=abc"]);
});

test("changing the page keeps everything else, unknown parameters too", async () => {
    const page = await open("?tab=x&status=PENDING&sort=asc&limit=20");
    await page.run((hook) => hook.setPage(2));
    assert.deepEqual(page.filters(), { ...defaults, page: 2, status: "PENDING", sort: "asc", limit: 20 });
    assert.equal(page.url(), "?tab=x&status=PENDING&sort=asc&limit=20&page=2");
    await page.run((hook) => hook.setPage(1));
    assert.equal(page.url(), "?tab=x&status=PENDING&sort=asc&limit=20");
});

test("defaults leave the URL, and choosing the same value again does nothing", async () => {
    const page = await open("?limit=20&sort=asc&sortBy=total&page=2");
    await page.run((hook) => hook.setLimit(20));
    await page.run((hook) => hook.setSorting({ id: "total", desc: false }));
    await page.run((hook) => hook.setPage(2));
    assert.equal(page.updates.length, 0);
    await page.run((hook) => hook.setLimit(10));
    await page.run((hook) => hook.setSorting({ id: "createdAt", desc: true }));
    assert.equal(page.url(), "");
});

test("bad values from the UI never get into the filters", async () => {
    const page = await open("?status=PENDING&driverId=abc&date=2026-12-29&page=2");
    await page.run((hook) => hook.setSorting({ id: "actions", desc: true }));
    assert.equal(page.updates.length, 0);
    await page.run((hook) => hook.setPage(Number.NaN));
    assert.equal(page.filters().page, 1);
    await page.run((hook) => hook.setLimit(500));
    assert.equal(page.filters().limit, 10);
    await page.run((hook) => hook.setDriverId("all"));
    await page.run((hook) => hook.setDate("2026-02-30"));
    assert.deepEqual(page.filters(), { ...defaults, status: "PENDING" });
});

test("clearing keeps the sorting and the page size, resetting doesn't", async () => {
    const page = await open("?tab=x&page=3&limit=20&status=PENDING&driverId=abc&date=2026-12-29&sort=asc&sortBy=total");
    await page.run((hook) => hook.setSearchInput("Ahmed"));
    await page.wait(400);
    await page.run((hook) => hook.setPage(2));
    assert.equal(page.hook().hasActiveFilters, true);
    await page.run((hook) => hook.clearFilters());
    assert.deepEqual(page.filters(), { ...defaults, limit: 20, sort: "asc", sortBy: "total" });
    assert.equal(page.url(), "?tab=x&limit=20&sort=asc&sortBy=total");
    assert.equal(page.hook().searchInput, "");
    assert.equal(page.hook().hasActiveFilters, false);
    await page.run((hook) => hook.resetAll());
    assert.deepEqual(page.filters(), defaults);
    assert.equal(page.url(), "?tab=x");
});

test("only business filters count as active", async () => {
    for (const query of ["page=2", "limit=20", "sort=asc", "sortBy=total"]) {
        assert.equal((await open(`?${query}`)).hook().hasActiveFilters, false, query);
    }
    for (const query of ["status=PENDING", "driverId=unassigned", "date=2026-12-29"]) {
        assert.equal((await open(`?${query}`)).hook().hasActiveFilters, true, query);
    }
});

test("the filters follow the URL when it changes from outside", async () => {
    const page = await open("?status=PENDING&page=2");
    await page.navigate("?status=PENDING");
    assert.deepEqual(page.filters(), { ...defaults, status: "PENDING" });
    await page.navigate("");
    assert.deepEqual(page.filters(), defaults);
    await page.navigate("?status=PENDING&page=2");
    assert.deepEqual(page.filters(), { ...defaults, status: "PENDING", page: 2 });
});

test("the search waits for the typing to stop, then changes together with the page", async () => {
    const page = await open("?page=3&status=PENDING");
    const count = page.renders.length;
    for (const text of ["A", "Ah", " Ahmed "]) {
        await page.run((hook) => hook.setSearchInput(text));
        assert.equal(page.hook().searchInput, text);
        await page.wait(300);
    }
    assert.equal(page.filters().search, undefined);
    assert.equal(page.filters().page, 3);
    await page.wait(100);
    await page.wait(1);
    assert.deepEqual(page.filters(), { ...defaults, status: "PENDING", search: "Ahmed" });

    const seen = new Set(page.renders.slice(count).map(({ filters }) => `${filters.search} ${filters.page}`));
    assert.deepEqual([...seen], ["undefined 3", "Ahmed 1"]);
    // The URL only learns about the page, without a new step in the history
    assert.deepEqual(page.updates.map(({ queryString, options }) => [queryString, options.history]), [["?status=PENDING", "replace"]]);
});

test("a space at the end is not a new search", async () => {
    const page = await open();
    await page.run((hook) => hook.setSearchInput("Ahmed"));
    await page.wait(400);
    await page.run((hook) => hook.setPage(2));
    const count = page.updates.length;
    await page.run((hook) => hook.setSearchInput("Ahmed "));
    await page.wait(400);
    assert.equal(page.filters().page, 2);
    assert.equal(page.updates.length, count);
});

test("search text is kept as written, up to the API's limit", async () => {
    const page = await open();
    for (const text of ["أحمد علي", "01012345678", "#1042"]) {
        await page.run((hook) => hook.setSearchInput(text));
        await page.wait(400);
        assert.equal(page.filters().search, text);
    }
    await page.run((hook) => hook.setSearchInput("a".repeat(150)));
    await page.wait(400);
    assert.equal(page.hook().searchInput.length, 100);
    assert.equal(page.filters().search.length, 100);
    assert.ok(page.updates.every(({ queryString }) => queryString === ""));
});

test("clearing the search works right away and cancels what was waiting", async () => {
    const page = await open("?page=3");
    await page.run((hook) => hook.setSearchInput("Ahm"));
    await page.run((hook) => hook.setSearchInput(""));
    await page.wait(1000);
    // Nothing was searched, so the page stays
    assert.deepEqual(page.filters(), { ...defaults, page: 3 });

    await page.run((hook) => hook.setSearchInput("Ahmed"));
    await page.wait(400);
    await page.run((hook) => hook.setPage(2));
    await page.run((hook) => hook.setSearchInput("Ahmed A"));
    await page.run((hook) => hook.setSearchInput(""));
    assert.deepEqual(page.filters(), defaults);
    await page.run((hook) => hook.setSearchInput("Omar"));
    await page.run((hook) => hook.clearFilters());
    await page.wait(1000);
    assert.deepEqual(page.filters(), defaults);
});

test("leaving the page cancels a waiting search", async () => {
    const page = await open("?page=3");
    await page.run((hook) => hook.setSearchInput("Ahmed"));
    await act(async () => roots.pop().unmount());
    await page.wait(1000);
    assert.equal(page.updates.length, 0);
});
