// The browser side: URLs, caching and the two mutations. The server is faked here
import assert from "node:assert/strict";
import { after, afterEach, beforeEach, test } from "node:test";
import {
    environmentManager,
    hashKey,
    MutationObserver,
    onlineManager,
    QueryClient,
    QueryObserver,
} from "@tanstack/react-query";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { load, stop } from "./setup.mjs";

const feature = "features/admin-customers";
const { adminCustomersOptions } = await load(`${feature}/_hooks/use-admin-customers.ts`);
const { adminCustomerOptions, adminCustomerOrdersOptions } = await load(`${feature}/_hooks/use-admin-customer.ts`);
const { accountActionOptions } = await load(`${feature}/_hooks/use-account-action.ts`);
const { updateCustomerOptions } = await load(`${feature}/_hooks/use-update-customer.ts`);
const { useCustomersFilters } = await load(`${feature}/_hooks/use-customers-filters.ts`);
const { adminCustomersKeys: keys, serializeAdminCustomersQuery } = await load(`${feature}/_utils/admin-customers-query.utils.ts`);
const filterUtils = await load(`${feature}/_utils/customers-filters.utils.ts`);
const utils = await load(`${feature}/_utils/customer.utils.ts`);

const realFetch = globalThis.fetch;
let client, requests, answer;
beforeEach(() => {
    environmentManager.setIsServer(() => false);
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    requests = [];
    // No test may reach a real server
    globalThis.fetch = (url, { signal, method = "GET", body } = {}) => {
        const request = { url, method, body, signal };
        requests.push(request);
        return new Promise((resolve, reject) => {
            signal?.addEventListener("abort", () => reject(signal.reason));
            Promise.resolve().then(() => answer(request)).then(resolve, reject);
        });
    };
});
afterEach(() => {
    onlineManager.setOnline(true);
    client.clear();
});
after(() => {
    globalThis.fetch = realFetch;
    return stop({ $disconnect() {} });
});

const query = { page: 1, limit: 10 };
const customer = {
    id: "c1", number: 7, name: "Sara", email: "sara@example.com", phoneNumber: "01012345678", version: "v1",
    accountStatus: "ACTIVE", suspension: null, archivedAt: null, canManage: true, addresses: [],
};
const version = "2026-06-27T12:00:00.000Z";
const expected = { version: "v1", status: "ACTIVE", isSuspended: false };
const detailKey = keys.detail("a", "c1");
const listKey = keys.list("a", query);
const ordersKey = keys.orders("a", "c1", 1);
const otherKey = keys.list("b", query);

// What one admin has loaded, and another one on the same computer
function fill(data = customer) {
    client.setQueryData(detailKey, { success: true, data });
    client.setQueryData(listKey, { data: ["rows"] });
    client.setQueryData(ordersKey, { data: ["orders"] });
    client.setQueryData(otherKey, { data: ["other"] });
}
const isOld = (key) => client.getQueryState(key).isInvalidated;
const shown = () => client.getQueryData(detailKey).data;
const watch = (options) => {
    const observer = new QueryObserver(client, { ...options, retry: false });
    observer.subscribe(() => {});
    return observer;
};
const settle = () => new Promise((resolve) => setImmediate(resolve));
const run = (options, variables) => new MutationObserver(client, options).mutate(variables);
const changeAccount = (change) => run(accountActionOptions(client, "a", "c1"), { expected, ...change });
const save = () => run(updateCustomerOptions(client, "a", "c1"), { name: "New", expected: { name: "Sara", phoneNumber: null } });
const answered = (accountStatus) => () => Response.json({ success: true, data: { id: "c1", accountStatus, version } });
const refuses = (status, code) => () => Response.json({ error: "No", code }, { status });
const gets = () => requests.filter(({ method }) => method === "GET").map(({ url }) => url);

// --- Codes, rules and the URL ---

test("customer codes have at least three digits", () => {
    assert.deepEqual([1, 42, 999, 1000].map(utils.getCustomerCode), ["CUS-001", "CUS-042", "CUS-999", "CUS-1000"]);
});

test("each status allows its own actions, and none for an account that can't be managed", () => {
    for (const [accountStatus, allowed] of [
        ["ACTIVE", ["suspend", "archive"]],
        ["SUSPENDED", ["reactivate", "archive"]],
        ["ARCHIVED", ["restore"]],
    ]) {
        const all = ["suspend", "reactivate", "archive", "restore"];
        assert.deepEqual(all.filter((name) => utils.canChangeAccount(name, { accountStatus, canManage: true })), allowed);
        assert.deepEqual(all.filter((name) => utils.canChangeAccount(name, { accountStatus, canManage: false })), []);
    }
});

test("an account is the same only when the version, status and ban all match", () => {
    assert.deepEqual(utils.getExpectedAccount(customer), expected);
    assert.equal(utils.isSameAccount(expected, { ...expected }), true);
    for (const difference of [{ version: "v2" }, { status: "SUSPENDED" }, { isSuspended: true }]) {
        assert.equal(utils.isSameAccount(expected, { ...expected, ...difference }), false);
    }
});

const params = (href) => Object.fromEntries(new URL(href, "http://localhost").searchParams);

test("links carry the page and status, never the search", () => {
    assert.deepEqual(params(filterUtils.getCustomersHref({ page: 2, status: "ARCHIVED" })), { page: "2", status: "ARCHIVED" });
    assert.deepEqual(params(filterUtils.getCustomersHref({ page: 1, status: null })), {});
    const href = filterUtils.getCustomerHref("c1", { page: 3, limit: 10, search: "01012345678" });
    assert.equal(new URL(href, "http://localhost").pathname, "/admin/customers/c1");
    assert.deepEqual(params(href), { page: "3" });
});

test("bad values in the URL count as missing", () => {
    const { page, status } = filterUtils.customersUrlParsers;
    assert.deepEqual(["2", "0", "-1", "abc", ""].map((value) => page.parse(value)), [2, null, null, null, null]);
    assert.deepEqual(["SUSPENDED", "ALL", "active"].map((value) => status.parse(value)), ["SUSPENDED", null, null]);
    // A real number, but further than the API can go
    assert.equal(filterUtils.toAdminCustomersQuery({ page: 2147483647, status: null }).page, 1);
    assert.deepEqual([filterUtils.parseSearch("   "), filterUtils.parseSearch(" sara ")], [undefined, "sara"]);
});

test("the same filters always give the same request", () => {
    assert.equal(serializeAdminCustomersQuery({ ...query, search: " sara ", status: undefined }), "page=1&limit=10&search=sara");
    assert.equal(hashKey(keys.list("a", { ...query, search: "" })), hashKey(listKey));
});

test("the filters hook keeps the search out of the URL and goes back to page one", async (t) => {
    // The hook draws nothing, so this is all React needs from a browser
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, window: globalThis, HTMLIFrameElement: class {} });
    globalThis.location = new URL("http://localhost/admin/customers");
    const node = { nodeType: 1, tagName: "DIV", nodeName: "DIV", namespaceURI: "http://www.w3.org/1999/xhtml", addEventListener() {} };
    const root = createRoot(Object.assign(node, { ownerDocument: { ...node, nodeType: 9 } }));
    t.mock.timers.enable({ apis: ["setTimeout"] });
    let hook;
    const updates = [];
    function Page() {
        hook = useCustomersFilters();
        return null;
    }
    await act(async () =>
        root.render(
            h(NuqsTestingAdapter, { searchParams: "?page=3&status=SUSPENDED", hasMemory: true, onUrlUpdate: (update) => updates.push(update.queryString) }, h(Page)),
        ),
    );
    const change = async (action) => {
        await act(async () => action());
        // Long enough for the search delay and for the URL to be written
        for (const ms of [1000, 1000, 1000]) await act(async () => t.mock.timers.tick(ms));
    };
    assert.deepEqual([hook.filters.page, hook.filters.status], [3, "SUSPENDED"]);

    await change(() => hook.setSearchInput("sara"));
    assert.deepEqual([hook.filters.page, hook.filters.search], [1, "sara"]);
    assert.equal(updates.at(-1), "?status=SUSPENDED");

    await change(() => hook.setPage(2));
    assert.equal(hook.filters.page, 2);
    await change(() => hook.setStatus("ARCHIVED"));
    assert.deepEqual([hook.filters.page, hook.filters.status], [1, "ARCHIVED"]);

    await change(() => hook.clearFilters());
    assert.deepEqual([hook.filters.status, hook.filters.search, hook.searchInput], [undefined, undefined, ""]);
    assert.ok(updates.every((url) => !url.includes("sara")));
    await act(async () => root.unmount());
});

// --- Caching ---

test("every key belongs to one admin, and details and orders to one customer", () => {
    const all = [
        ...["a", "b"].flatMap((admin) => [
            keys.list(admin, query),
            ...["c1", "c2"].flatMap((id) => [keys.detail(admin, id), keys.orders(admin, id, 1), keys.orders(admin, id, 2)]),
        ]),
    ];
    assert.equal(new Set(all.map(hashKey)).size, all.length);
    for (const key of all) assert.deepEqual(key.slice(0, 1), ["admin"]);
});

test("old rows are only kept for the same admin, and old orders for the same customer", () => {
    const list = { data: [], statistics: {} };
    const before = (queryKey) => adminCustomersOptions("a", { ...query, page: 2 }).placeholderData(list, { queryKey });
    assert.equal(before(keys.list("a", query)).isOtherList, false);
    assert.equal(before(keys.list("a", { ...query, search: "x" })).isOtherList, true);
    assert.equal(before(keys.list("b", query)), undefined);

    const orders = { data: [] };
    const kept = (queryKey) => adminCustomerOrdersOptions("a", "c1", 2).placeholderData(orders, { queryKey });
    assert.equal(kept(keys.orders("a", "c1", 1)), orders);
    assert.equal(kept(keys.orders("a", "c2", 1)), undefined);
    assert.equal(kept(keys.orders("b", "c1", 1)), undefined);
});

test("moving through the orders doesn't load the profile again", async () => {
    answer = () => Response.json({ success: true, data: [] });
    watch(adminCustomerOptions("a", "c1"));
    const orders = watch(adminCustomerOrdersOptions("a", "c1", 1));
    await settle();
    orders.setOptions({ ...adminCustomerOrdersOptions("a", "c1", 2), retry: false });
    await settle();
    assert.deepEqual(gets(), [
        "/api/admin/customers/c1",
        "/api/admin/customers/c1/orders?page=1",
        "/api/admin/customers/c1/orders?page=2",
    ]);
});

test("a canceled list request is aborted, and a broken link is never sent", async () => {
    answer = () => new Promise(() => {});
    watch(adminCustomersOptions("a", query));
    await settle();
    await client.cancelQueries({ queryKey: listKey });
    assert.equal(requests[0].signal.aborted, true);

    await assert.rejects(client.fetchQuery(adminCustomerOptions("a", "../x")), { cause: 400 });
    assert.equal(requests.length, 1);
});

// --- Account actions ---

test("each action is posted to its own path, without the action in the body", async () => {
    for (const change of [{ action: "suspend", reason: "Spam" }, { action: "reactivate" }, { action: "archive" }, { action: "restore" }]) {
        requests = [];
        answer = answered("ACTIVE");
        await changeAccount(change);
        const { action, ...data } = change;
        assert.deepEqual(
            [requests[0].url, requests[0].method, JSON.parse(requests[0].body)],
            [`/api/admin/customers/c1/${action}`, "POST", { expected, ...data }],
        );
    }
});

test("a saved suspension shows at once and makes the profile and statistics old, not the orders", async () => {
    fill();
    answer = answered("SUSPENDED");
    await changeAccount({ action: "suspend", reason: "Spam" });
    assert.deepEqual(
        [shown().accountStatus, shown().version, shown().suspension],
        ["SUSPENDED", version, { reason: "Spam", until: null }],
    );
    assert.deepEqual([detailKey, listKey, ordersKey, otherKey].map(isOld), [true, true, false, false]);
});

test("reactivating and restoring update what is shown", async () => {
    fill({ ...customer, accountStatus: "SUSPENDED", suspension: { reason: "Spam", until: null } });
    answer = answered("ACTIVE");
    await changeAccount({ action: "reactivate" });
    assert.deepEqual([shown().accountStatus, shown().suspension], ["ACTIVE", null]);

    fill({ ...customer, accountStatus: "ARCHIVED", archivedAt: version });
    await changeAccount({ action: "restore" });
    assert.deepEqual([shown().accountStatus, shown().archivedAt], ["ACTIVE", null]);
    // The lists are thrown away, so none shows the customer where they no longer are
    assert.equal(client.getQueryState(listKey), undefined);
    assert.notEqual(client.getQueryState(otherKey), undefined);
});

test("archiving drops the lists and doesn't reload the page being left", async () => {
    fill();
    // Like the open page. It has fresh data, so watching it asks for nothing
    watch({ ...adminCustomerOptions("a", "c1"), staleTime: Infinity });
    answer = answered("ARCHIVED");
    await changeAccount({ action: "archive" });
    await settle();
    assert.equal(client.getQueryState(listKey), undefined);
    assert.equal(isOld(detailKey), true);
    assert.deepEqual(gets(), []);
});

test("a refused or lost action is sent once, and loads the account again", async () => {
    for (const reply of [
        refuses(409, "CUSTOMER_CHANGED"),
        refuses(409, "CUSTOMER_HAS_ACTIVE_ORDERS"),
        refuses(404),
        refuses(500),
        () => Promise.reject(new TypeError("Offline")),
    ]) {
        fill();
        requests = [];
        answer = reply;
        await assert.rejects(changeAccount({ action: "archive" }));
        assert.equal(requests.length, 1);
        assert.deepEqual(shown(), customer);
        assert.deepEqual([detailKey, listKey, ordersKey].map(isOld), [true, true, false]);
    }
});

test("a 409 keeps its code, and a bad request changes nothing", async () => {
    fill();
    answer = refuses(409, "CUSTOMER_CHANGED");
    await assert.rejects(changeAccount({ action: "archive" }), { code: "CUSTOMER_CHANGED", cause: 409 });
    fill();
    answer = refuses(400);
    await assert.rejects(changeAccount({ action: "archive" }), { cause: 400 });
    assert.deepEqual([detailKey, listKey].map(isOld), [false, false]);
});

test("a 401 or 403 removes everything this admin loaded, and nothing of another", async () => {
    for (const status of [401, 403]) {
        for (const request of [() => changeAccount({ action: "archive" }), save]) {
            fill();
            answer = refuses(status);
            await assert.rejects(request(), { cause: status });
            for (const key of [detailKey, listKey, ordersKey]) assert.equal(client.getQueryData(key), undefined);
            assert.deepEqual(client.getQueryData(otherKey), { data: ["other"] });
        }
    }
});

test("offline, an action fails right away instead of waiting to be sent", async () => {
    onlineManager.setOnline(false);
    answer = () => Promise.reject(new TypeError("Offline"));
    await assert.rejects(changeAccount({ action: "suspend", reason: "Spam" }), TypeError);
    assert.equal(requests.length, 1);
});

// --- Editing ---

test("a saved edit shows at once and makes the lists old, not the orders", async () => {
    fill();
    answer = () => Response.json({ success: true, data: { id: "c1", name: "New", version } });
    await save();
    assert.deepEqual([requests[0].url, requests[0].method], ["/api/admin/customers/c1", "PATCH"]);
    assert.deepEqual([shown().name, shown().version, shown().email], ["New", version, customer.email]);
    assert.deepEqual([detailKey, listKey, ordersKey, otherKey].map(isOld), [true, true, false, false]);
});

test("a refused edit keeps what was there and loads the customer again", async () => {
    fill();
    answer = refuses(409, "CUSTOMER_CHANGED");
    await assert.rejects(save(), { code: "CUSTOMER_CHANGED" });
    assert.equal(requests.length, 1);
    assert.deepEqual(shown(), customer);
    assert.deepEqual([detailKey, listKey].map(isOld), [true, true]);
});
