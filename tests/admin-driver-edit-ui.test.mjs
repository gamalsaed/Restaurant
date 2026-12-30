import assert from "node:assert/strict";
import fs from "node:fs";
import { after, afterEach, beforeEach, test } from "node:test";
import { environmentManager, MutationObserver, onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, stop } from "./setup.mjs";

const feature = "features/admin-drivers";
const page = "app/[locale]/(admin)/admin/delivery/[driverId]/_components";
const { updateDriverOptions } = await load(`${feature}/_hooks/use-update-driver.ts`);
const { DriverEditError } = await load(`${feature}/_services/admin-drivers-client.service.ts`);
const { adminDriversKeys } = await load(`${feature}/_utils/admin-drivers-query.utils.ts`);
const { adminOrdersKeys } = await load("features/admin-orders/_utils/admin-orders-query.utils.ts");
const { DriverAccountCard } = await load(`${page}/driver-account-card.tsx`);
const { EditDriverForm } = await load(`${page}/edit-driver-form.tsx`);

const locales = ["en", "ar"];
const messages = (locale) => JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)));
const words = (locale) => messages(locale).Admin.Drivers.Details;

const realFetch = globalThis.fetch;
let client, requests, answer;
beforeEach(() => {
    environmentManager.setIsServer(() => false);
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    requests = [];
    // No test may reach a real server
    globalThis.fetch = async (url, { method = "GET", body } = {}) => {
        requests.push({ url, method, body });
        return answer();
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

const version = "2026-06-27T13:00:00.000Z";
const driver = (data) => ({
    id: "d1", number: 1, name: "Karim", username: "karim", email: "karim@example.com", phoneNumber: "01012345678",
    accountStatus: "ACTIVE", availability: "AVAILABLE", activeCount: 0, deliveredCount: 0, failedCount: 0, withdrawnCount: 0,
    isAvailable: true, archivedAt: null, suspension: null, activeAssignments: [], createdAt: "2026-06-01T10:00:00.000Z",
    version: "2026-06-27T12:00:00.000Z", ...data,
});
const detailKey = adminDriversKeys.detail("a", "d1");
const request = { name: "New", expected: { version: driver().version } };
const save = () => new MutationObserver(client, updateDriverOptions(client, "a", "d1")).mutate(request);
const answered = () => Response.json({ success: true, data: { id: "d1", name: "New", version } });
const refuses = (status, code) => () => Response.json({ error: "private", code }, { status });

// Everything the name or the phone can show in, and things it can't
const stale = [
    detailKey, adminDriversKeys.list("a", { page: 2, limit: 10, status: "SUSPENDED" }),
    adminOrdersKeys.list("a", { page: 3, limit: 10, sort: "desc", sortBy: "createdAt" }), adminOrdersKeys.board("a"),
    adminOrdersKeys.detail("a", "o1"), adminOrdersKeys.driverOptions("a", "o1", { page: 1, limit: 5 }), adminOrdersKeys.deliveryOptions("a"),
];
const untouched = [
    adminDriversKeys.history("a", "d1", 1), adminDriversKeys.detail("a", "d2"), adminDriversKeys.detail("b", "d1"),
    adminOrdersKeys.detail("b", "o1"), ["admin", "a", "customers", "list"],
];
function fill() {
    client.setQueryData(detailKey, { success: true, data: driver() });
    for (const key of [...stale.slice(1), ...untouched]) client.setQueryData(key, { data: [] });
}
const isOld = (key) => client.getQueryState(key).isInvalidated;
const shown = () => client.getQueryData(detailKey).data;

test("a saved edit shows at once, and only what shows the driver gets old", async () => {
    fill();
    answer = answered;
    await save();
    assert.deepEqual(requests.map(({ url, method, body }) => [url, method, JSON.parse(body)]), [["/api/admin/drivers/d1", "PATCH", request]]);
    assert.deepEqual([shown().name, shown().version, shown().email], ["New", version, "karim@example.com"]);
    for (const key of stale) assert.equal(isOld(key), true, JSON.stringify(key));
    for (const key of untouched) assert.equal(isOld(key), false, JSON.stringify(key));
});

test("a refused save keeps what was there, loads it again and isn't sent twice", async () => {
    for (const [post, status, code] of [
        [refuses(409, "DRIVER_CHANGED"), 409, "DRIVER_CHANGED"], [refuses(409, "DRIVER_ARCHIVED"), 409, "DRIVER_ARCHIVED"],
        [refuses(404), 404, undefined], [refuses(500), 500, undefined],
    ]) {
        client.clear();
        fill();
        requests = [];
        answer = post;
        const error = await save().then(() => null, (error) => error);
        assert.ok(error instanceof DriverEditError);
        assert.deepEqual([error.cause, error.code, requests.length], [status, code, 1]);
        assert.deepEqual(shown(), driver());
        for (const key of stale) assert.equal(isOld(key), true, JSON.stringify(key));
    }
    // Nothing was saved for these, so there is nothing to load
    for (const status of [400, 415]) {
        client.clear();
        fill();
        answer = refuses(status);
        await assert.rejects(save());
        for (const key of stale) assert.equal(isOld(key), false, JSON.stringify(key));
    }
});

test("offline, a save fails right away instead of waiting to be sent", async () => {
    fill();
    onlineManager.setOnline(false);
    answer = () => { throw new TypeError("Offline"); };
    await assert.rejects(save(), TypeError);
    assert.equal(requests.length, 1);
});

const render = (locale, element) =>
    renderToStaticMarkup(h(NextIntlClientProvider, { locale, messages: messages(locale), timeZone: "UTC" }, h(QueryClientProvider, { client }, element)));
const getText = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();
// The words on each button, and whether it can be used
const buttons = (html) =>
    (html.match(/<button.*?<\/button>/g) ?? []).map((button) => [getText(button), !/ (aria-)?disabled="(true)?"/.test(button)]);

test("both languages have the same driver texts", () => {
    const paths = (value, path = "") =>
        typeof value === "string" ? [path] : Object.entries(value).flatMap(([key, next]) => paths(next, `${path}.${key}`));
    assert.deepEqual(paths(words("ar")).sort(), paths(words("en")).sort());
});

test("only Edit is on, and not for an archived driver", () => {
    for (const locale of locales) {
        const t = words(locale).Account;
        const card = (data) => render(locale, h(DriverAccountCard, { userId: "a", driver: data, onReload: async () => data }));
        for (const data of [driver(), driver({ accountStatus: "SUSPENDED", suspension: { reason: "Late", until: null } })]) {
            assert.deepEqual(buttons(card(data)), [[t.edit, true], [t.suspend, false], [t.reactivate, false], [t.archive, false]]);
        }
        const html = card(driver({ accountStatus: "ARCHIVED", archivedAt: "2026-06-20T10:00:00.000Z" }));
        assert.deepEqual(buttons(html), [[t.edit, false], [t.suspend, false], [t.reactivate, false], [t.archive, false], [t.restore, false]]);
        assert.ok(getText(html).includes(getText(t.archivedEdit)));
    }
});

test("the form starts with the current name and phone, and has nothing to save yet", () => {
    for (const locale of locales) {
        const t = words(locale).Edit;
        const html = render(locale, h(EditDriverForm, { profile: { name: "Karim", phoneNumber: "01012345678" }, isSaving: false, isStale: false, onSave() {}, onCancel() {} }));
        assert.deepEqual(buttons(html), [[t.cancel, true], [t.save, false]]);
        for (const label of [t.name, t.phone]) assert.ok(getText(html).includes(label), label);
        assert.equal((html.match(/<input/g) ?? []).length, 2);
    }
});
