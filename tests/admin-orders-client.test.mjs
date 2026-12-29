import assert from "node:assert/strict";
import { after, afterEach, beforeEach, test } from "node:test";
import { environmentManager, hashKey, QueryClient, QueryClientProvider, QueryObserver } from "@tanstack/react-query";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, stop } from "./setup.mjs";

const feature = "features/admin-orders";
const { adminOrdersKeys: keys, serializeAdminOrdersQuery, shouldRetry } = await load(`${feature}/_utils/admin-orders-query.utils.ts`);
const { fetchAdminOrders, fetchDeliveryOptions } = await load(`${feature}/_services/admin-orders-client.service.ts`);
const { adminOrdersOptions, useAdminOrders } = await load(`${feature}/_hooks/use-admin-orders.ts`);
const { deliveryOptionsOptions, useDeliveryOptions } = await load(`${feature}/_hooks/use-delivery-options.ts`);
const { adminOrdersQuerySchema } = await load(`${feature}/_schemas/admin-orders.schema.ts`);

const base = { page: 1, limit: 10, sort: "desc", sortBy: "createdAt" };
const defaults = "page=1&limit=10&sort=desc&sortBy=createdAt";
const realFetch = globalThis.fetch;
const wait = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms));
// Not a fixed time, a busy computer can be slow
async function settle() {
    do await wait(5);
    while (client.isFetching());
}

// No test may reach a real server
let requests;
let answer;
let client;
beforeEach(() => {
    environmentManager.setIsServer(() => false);
    requests = [];
    answer = () => Response.json({ success: true, data: [] });
    globalThis.fetch = (url, { signal } = {}) => {
        requests.push({ url, signal });
        return new Promise((resolve, reject) => {
            signal?.throwIfAborted();
            signal?.addEventListener("abort", () => reject(signal.reason));
            Promise.resolve().then(() => answer(url)).then(resolve, reject);
        });
    };
    client = new QueryClient();
});
afterEach(() => client.clear());
after(() => {
    globalThis.fetch = realFetch;
    return stop({ $disconnect() {} });
});

const never = () => new Promise(() => {});
const ordersPage = (url) => {
    const page = Number(new URL(url, "http://test").searchParams.get("page"));
    return Response.json({ success: true, data: [{ id: `order-${page}` }], pagination: { page } });
};
const status = (code) => () => Response.json({ error: "private detail" }, { status: code });
function watch(options) {
    const observer = new QueryObserver(client, { ...options, retryDelay: 0 });
    const unsubscribe = observer.subscribe(() => {});
    return {
        result: () => observer.getCurrentResult(),
        change: (next) => observer.setOptions({ ...next, retryDelay: 0 }),
        refetch: () => observer.refetch(),
        unsubscribe,
    };
}
const orders = (filters, userId = "admin-1") => adminOrdersOptions({ userId, filters: { ...base, ...filters } });

test("all filters are sent in one query", () => {
    assert.equal(serializeAdminOrdersQuery(base), defaults);
    assert.equal(
        serializeAdminOrdersQuery({
            sortBy: "total", sort: "asc", date: "2026-12-29", driverId: "driver-id",
            status: "PENDING", search: "Ahmed", limit: 25, page: 2,
        }),
        "page=2&limit=25&search=Ahmed&status=PENDING&driverId=driver-id&date=2026-12-29&sort=asc&sortBy=total",
    );
    assert.ok(serializeAdminOrdersQuery({ ...base, driverId: "unassigned" }).includes("driverId=unassigned"));
});

test("empty filters, \"all\" and unknown fields are not sent", () => {
    const empty = { search: "  ", status: undefined, driverId: "", date: null };
    const extra = { status: "all", driverId: "all", userId: "someone", role: "admin" };
    assert.equal(serializeAdminOrdersQuery({ ...base, ...empty }), defaults);
    assert.equal(serializeAdminOrdersQuery({ ...base, ...extra }), defaults);
    // Someone can really search for this word
    assert.ok(serializeAdminOrdersQuery({ ...base, search: "all" }).includes("search=all"));
});

test("the server reads back the exact search text", () => {
    for (const search of ["أحمد علي", "Ahmed", "01012345678", "#1042", "a&b=c+d%"]) {
        const query = serializeAdminOrdersQuery({ ...base, search: `  ${search} ` });
        const parsed = adminOrdersQuerySchema.parse(Object.fromEntries(new URL(`http://test/?${query}`).searchParams));
        assert.deepEqual(parsed, { ...base, search });
    }
    assert.ok(serializeAdminOrdersQuery({ ...base, search: "#1042" }).includes("search=%231042"));
});

test("keys change with the user and every filter, but not with the way a filter is written", () => {
    const key = (filters, userId = "admin-1") => hashKey(keys.list(userId, { ...base, ...filters }));
    const different = [
        key(), key({}, "admin-2"), key({ page: 2 }), key({ limit: 20 }), key({ search: "a" }),
        key({ status: "PENDING" }), key({ driverId: "d" }), key({ date: "2026-12-29" }),
        key({ sort: "asc" }), key({ sortBy: "total" }),
    ];
    assert.equal(new Set(different).size, different.length);
    assert.equal(key({ search: " a " }), key({ search: "a" }));
    assert.equal(key({ search: " ", driverId: "all" }), key());
});

test("refreshing one user's orders leaves the drivers and other users alone", async () => {
    const cached = [keys.list("admin-1", base), keys.list("admin-1", { ...base, page: 2 }), keys.deliveryOptions("admin-1"), keys.list("admin-2", base)];
    for (const key of cached) client.setQueryData(key, {});
    await client.invalidateQueries({ queryKey: keys.orders("admin-1") });
    assert.deepEqual(cached.map((key) => client.getQueryState(key).isInvalidated), [true, true, false, false]);
});

test("the client returns the whole response", async () => {
    const page = { success: true, data: [{ id: "1" }], pagination: { page: 1 } };
    answer = () => Response.json(page);
    const { signal } = new AbortController();
    assert.deepEqual(await fetchAdminOrders(base, signal), page);
    assert.deepEqual(requests, [{ url: `/api/admin/orders?${defaults}`, signal }]);

    const drivers = { success: true, data: [{ id: "d", number: 1, name: "Omar" }] };
    answer = () => Response.json(drivers);
    assert.deepEqual(await fetchDeliveryOptions(), drivers);
    assert.equal(requests[1].url, "/api/admin/delivery-options");
});

test("the client throws on failures, with the status and without the server's text", async () => {
    for (const code of [400, 401, 403, 404, 500]) {
        answer = status(code);
        for (const request of [fetchAdminOrders(base), fetchDeliveryOptions()]) {
            await assert.rejects(request, (error) => error.cause === code && !error.message.includes("private"));
        }
    }
    answer = () => { throw new TypeError("Failed to fetch"); };
    await assert.rejects(fetchAdminOrders(base), TypeError);

    answer = never;
    const controller = new AbortController();
    const request = fetchAdminOrders(base, controller.signal);
    controller.abort();
    await assert.rejects(request, { name: "AbortError" });
});

test("only network and server errors are tried again, two times at most", async () => {
    for (const code of [400, 401, 403, 404]) assert.equal(shouldRetry(0, new Error("", { cause: code })), false);
    assert.equal(shouldRetry(0, new DOMException("", "AbortError")), false);
    assert.deepEqual([0, 1, 2].map((failures) => shouldRetry(failures, new TypeError())), [true, true, false]);

    for (const [code, expected] of [[500, 3], [400, 1]]) {
        requests = [];
        answer = status(code);
        const query = watch(orders({ page: code }));
        await settle();
        assert.equal(requests.length, expected);
        assert.equal(query.result().isError, true);
        assert.equal(query.result().data, undefined);
        query.unsubscribe();
    }
});

test("the hooks load nothing without a user", async () => {
    const seen = [];
    function Page() {
        seen.push(useAdminOrders({ userId: undefined, filters: base }), useDeliveryOptions(undefined));
        return null;
    }
    renderToStaticMarkup(h(QueryClientProvider, { client }, h(Page)));
    assert.deepEqual(seen.map(({ isPending, isEnabled }) => [isPending, isEnabled]), [[true, false], [true, false]]);

    const queries = [watch(adminOrdersOptions({ userId: undefined, filters: base })), watch(deliveryOptionsOptions())];
    await settle();
    assert.equal(requests.length, 0);
    queries.forEach((query) => query.unsubscribe());
});

test("the old page stays only while another page of the same list loads", async () => {
    const changes = [
        { search: "a" }, { status: "PENDING" }, { driverId: "d" }, { date: "2026-12-29" },
        { limit: 20 }, { sort: "asc" }, { sortBy: "total" },
    ];
    for (const next of [...changes.map((change) => orders(change)), orders({}, "admin-2"), adminOrdersOptions({ userId: undefined, filters: base })]) {
        client.clear();
        answer = ordersPage;
        const query = watch(orders());
        await settle();
        assert.equal(query.result().isPlaceholderData, false);

        answer = never;
        query.change(orders({ page: 2 }));
        assert.equal(query.result().data.data[0].id, "order-1");
        assert.equal(query.result().isPlaceholderData, true);
        // Also when the filters change before that page arrived
        query.change(next);
        assert.equal(query.result().data, undefined);
        assert.equal(query.result().isPending, true);
        query.unsubscribe();
    }
});

test("the new page replaces the old one, and a request nobody needs is canceled", async () => {
    answer = ordersPage;
    const query = watch(orders());
    await settle();
    query.change(orders({ page: 2 }));
    await settle();
    assert.equal(query.result().data.pagination.page, 2);
    assert.equal(query.result().isPlaceholderData, false);

    answer = never;
    query.change(orders({ page: 3 }));
    await wait();
    query.change(orders({ page: 4 }));
    assert.deepEqual(requests.slice(-2).map(({ signal }) => signal.aborted), [true, false]);
    query.unsubscribe();
    assert.equal(requests.at(-1).signal.aborted, true);
});

test("changing the orders filters doesn't load the drivers again", async () => {
    answer = ordersPage;
    const drivers = watch(deliveryOptionsOptions("admin-1"));
    const query = watch(orders());
    await settle();
    query.change(orders({ status: "PENDING" }));
    await settle();
    assert.equal(requests.filter(({ url }) => url.includes("delivery-options")).length, 1);
    drivers.unsubscribe();
    query.unsubscribe();
});

test("losing access hides everything this user loaded", async () => {
    for (const code of [401, 403]) {
        client.clear();
        answer = ordersPage;
        client.setQueryData(keys.list("admin-2", base), "other");
        const drivers = watch(deliveryOptionsOptions("admin-1"));
        const pending = watch(orders({ status: "PENDING" }));
        const query = watch(orders());
        await settle();
        query.change(orders({ page: 2 }));
        await settle();

        // One request is still running when the other one is refused
        answer = (url) => (url.includes("PENDING") ? never() : status(code)());
        pending.refetch();
        await query.refetch();
        await settle();
        // Leaving that page must not bring its old data back
        pending.unsubscribe();
        for (const { result } of [drivers, pending, query]) {
            assert.equal(result().data, undefined);
            assert.equal(result().error.cause, code);
            assert.equal(result().fetchStatus, "idle");
        }
        assert.equal(client.getQueryData(keys.list("admin-1", base)), undefined);
        assert.equal(client.getQueryData(keys.list("admin-1", { ...base, status: "PENDING" })), undefined);
        assert.equal(client.getQueryData(keys.list("admin-2", base)), "other");

        answer = never;
        query.change(orders({ page: 3 }));
        assert.equal(query.result().data, undefined);

        // Signing in again makes it work
        answer = ordersPage;
        query.change(orders());
        await settle();
        assert.equal(query.result().data.data[0].id, "order-1");
        drivers.unsubscribe();
        query.unsubscribe();
    }
});

test("a refresh that fails for another reason keeps the orders", async () => {
    answer = ordersPage;
    const query = watch(orders());
    await settle();
    answer = status(500);
    await query.refetch();
    assert.equal(query.result().isError, true);
    assert.equal(query.result().data.data[0].id, "order-1");
    query.unsubscribe();
});
