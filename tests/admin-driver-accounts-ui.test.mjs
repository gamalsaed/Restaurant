// The cache after account and availability changes, and what the page shows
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
const { driverAccountOptions } = await load(`${feature}/_hooks/use-driver-account-action.ts`);
const { driverAvailabilityOptions } = await load(`${feature}/_hooks/use-driver-availability.ts`);
const { DriverManageError } = await load(`${feature}/_services/admin-drivers-client.service.ts`);
const { adminDriversKeys } = await load(`${feature}/_utils/admin-drivers-query.utils.ts`);
const { adminOrdersKeys } = await load("features/admin-orders/_utils/admin-orders-query.utils.ts");
const { DriverAccountCard } = await load(`${page}/driver-account-card.tsx`);
const { AvailabilityControl } = await load(`${page}/availability-control.tsx`);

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
        requests.push({ url, method, body: JSON.parse(body) });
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
    id: "d1", number: 7, name: "Karim", username: "karim", email: "karim@example.com", phoneNumber: "01012345678",
    accountStatus: "ACTIVE", availability: "AVAILABLE", activeCount: 0, deliveredCount: 0, failedCount: 0, withdrawnCount: 0,
    isAvailable: true, availabilityVersion: "2026-06-01T10:00:00.000Z", canManage: true, archivedAt: null, suspension: null,
    activeAssignments: [], createdAt: "2026-06-01T10:00:00.000Z", version: "2026-06-27T12:00:00.000Z", ...data,
});
const suspended = driver({ accountStatus: "SUSPENDED", availability: "UNAVAILABLE", suspension: { reason: "Late", until: null } });
const archived = driver({ accountStatus: "ARCHIVED", availability: "UNAVAILABLE", archivedAt: "2026-06-20T10:00:00.000Z" });
const expected = { version: driver().version, status: "ACTIVE", isSuspended: false };

const detailKey = adminDriversKeys.detail("a", "d1");
const listKey = adminDriversKeys.list("a", { page: 2, limit: 10, search: "kar" });
// Everywhere an account or a switch can show
const stale = [
    detailKey, listKey, adminOrdersKeys.list("a", { page: 3, limit: 10, sort: "desc", sortBy: "createdAt" }), adminOrdersKeys.board("a"),
    adminOrdersKeys.detail("a", "o1"), adminOrdersKeys.driverOptions("a", "o1", { page: 1, limit: 5 }), adminOrdersKeys.deliveryOptions("a"),
];
const untouched = [
    adminDriversKeys.history("a", "d1", 1), adminDriversKeys.detail("a", "d2"), adminDriversKeys.detail("b", "d1"),
    ["admin", "a", "customers", "list"],
];
function fill(data = driver()) {
    client.clear();
    requests = [];
    client.setQueryData(detailKey, { success: true, data });
    for (const key of [...stale.slice(1), ...untouched]) client.setQueryData(key, { data: [] });
}
const isOld = (key) => client.getQueryState(key)?.isInvalidated;
const shown = () => client.getQueryData(detailKey).data;
const mutate = (options, variables) => new MutationObserver(client, options(client, "a", "d1")).mutate(variables);
const refuses = (status, code) => () => Response.json({ error: "private", code }, { status });

test("each action shows at once and makes only what shows the driver old", async () => {
    for (const [action, start, saved, wanted] of [
        ["suspend", driver(), "SUSPENDED", { availability: "UNAVAILABLE", suspension: { reason: "Late", until: null } }],
        ["reactivate", suspended, "ACTIVE", { availability: "AVAILABLE", suspension: null }],
        ["archive", driver(), "ARCHIVED", { availability: "UNAVAILABLE" }],
        ["restore", archived, "ACTIVE", { availability: "AVAILABLE", archivedAt: null }],
    ]) {
        fill(start);
        answer = () => Response.json({ success: true, data: { id: "d1", accountStatus: saved, version } });
        const reason = action === "suspend" ? { reason: "Late" } : {};
        await mutate(driverAccountOptions, { action, expected, ...reason });
        assert.deepEqual(requests, [{ url: `/api/admin/drivers/d1/${action}`, method: "POST", body: { expected, ...reason } }]);
        assert.deepEqual([shown().accountStatus, shown().version], [saved, version]);
        for (const [key, value] of Object.entries(wanted)) assert.deepEqual(shown()[key], value, `${action}: ${key}`);
        for (const key of stale) {
            // Archiving and restoring drop the lists, the driver moved to another one
            if (key === listKey && (action === "archive" || action === "restore")) assert.equal(client.getQueryData(key), undefined);
            else assert.equal(isOld(key), true, `${action}: ${JSON.stringify(key)}`);
        }
        for (const key of untouched) assert.equal(isOld(key), false, `${action}: ${JSON.stringify(key)}`);
    }
});

test("a saved switch shows at once", async () => {
    fill();
    const data = { id: "d1", isAvailable: false, availability: "UNAVAILABLE", availabilityVersion: version };
    answer = () => Response.json({ success: true, data });
    const request = { isAvailable: false, expected: { availabilityVersion: driver().availabilityVersion } };
    await mutate(driverAvailabilityOptions, request);
    assert.deepEqual(requests, [{ url: "/api/admin/drivers/d1/availability", method: "PATCH", body: request }]);
    assert.deepEqual([shown().isAvailable, shown().availability, shown().availabilityVersion], [false, "UNAVAILABLE", version]);
    for (const key of stale) assert.equal(isOld(key), true, JSON.stringify(key));
    for (const key of untouched) assert.equal(isOld(key), false, JSON.stringify(key));
});

const changes = [
    [driverAccountOptions, { action: "archive", expected }],
    [driverAvailabilityOptions, { isAvailable: false, expected: { availabilityVersion: version } }],
];

test("a refused change isn't sent twice, and loads again when something may have changed", async () => {
    for (const [options, variables] of changes) {
        for (const [status, code, loadsAgain] of [
            [409, "DRIVER_CHANGED", true], [409, "DRIVER_HAS_ACTIVE_DELIVERY", true], [404, undefined, true],
            [500, undefined, true], [400, undefined, false], [415, undefined, false],
        ]) {
            fill();
            answer = refuses(status, code);
            const error = await mutate(options, variables).then(() => null, (error) => error);
            assert.ok(error instanceof DriverManageError);
            assert.deepEqual([error.cause, error.code, requests.length], [status, code, 1]);
            // Nothing was changed on screen before the server said so
            assert.deepEqual(shown(), driver());
            for (const key of stale) assert.equal(isOld(key), loadsAgain, `${status}: ${JSON.stringify(key)}`);
        }
        fill();
        onlineManager.setOnline(false);
        answer = () => { throw new TypeError("Offline"); };
        await assert.rejects(mutate(options, variables), TypeError);
        assert.equal(requests.length, 1);
        assert.equal(isOld(detailKey), true);
        onlineManager.setOnline(true);
    }
});

const render = (locale, element) =>
    renderToStaticMarkup(h(NextIntlClientProvider, { locale, messages: messages(locale), timeZone: "UTC" }, h(QueryClientProvider, { client }, element)));
const getText = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();
// The words on each button, and whether it can be used
const buttons = (html) =>
    (html.match(/<button.*?<\/button>/g) ?? []).map((button) => [getText(button), !/ (aria-)?disabled="(true)?"/.test(button)]);

test("the account buttons follow the status, the delivery in hand and the role", () => {
    for (const locale of locales) {
        const t = words(locale).Account;
        const card = (data) =>
            render(locale, h(DriverAccountCard, { userId: "a", driver: data, onReload: async () => data, listHref: "/admin/delivery" }));
        const all = (edit, suspend, reactivate, archive) =>
            [[t.edit, edit], [t.suspend, suspend], [t.reactivate, reactivate], [t.archive, archive]];

        assert.deepEqual(buttons(card(driver())), [[messages(locale).Admin.Tools.reset, true], ...all(true, true, false, true)]);
        assert.deepEqual(buttons(card(suspended)), all(true, false, true, true));
        assert.deepEqual(buttons(card(archived)), [...all(false, false, false, false), [t.restore, true]]);
        for (const [data, expectedButtons, note] of [
            [driver({ activeCount: 1, availability: "BUSY" }), [[messages(locale).Admin.Tools.reset, true], ...all(true, false, false, false)], t.activeDelivery],
            [driver({ canManage: false }), all(true, false, false, false), t.notManageable],
        ]) {
            const html = card(data);
            assert.deepEqual(buttons(html), expectedButtons);
            assert.ok(getText(html).includes(getText(note)), `${locale}: ${note}`);
        }
        assert.ok(!getText(card(driver())).includes(t.activeDelivery));
    }
});

test("the switch says what it does, and is off for a driver who isn't active", () => {
    for (const locale of locales) {
        const t = words(locale).Availability;
        for (const [data, label, isOn, hint] of [
            [driver(), t.turnOff, true, t.onHint],
            [driver({ activeCount: 1 }), t.turnOff, true, t.busyHint],
            [driver({ isAvailable: false }), t.turnOn, true, t.offHint],
            [suspended, t.turnOff, false, t.inactiveHint],
            [archived, t.turnOff, false, t.inactiveHint],
        ]) {
            const html = render(locale, h(AvailabilityControl, { userId: "a", driver: data, onReload: async () => data }));
            assert.deepEqual(buttons(html), [[label, isOn]], `${locale}: ${hint}`);
            assert.ok(getText(html).includes(getText(hint)), `${locale}: ${hint}`);
        }
    }
});

test("drivers have every text the shared window asks for, in both languages", () => {
    const paths = (value, path = "") =>
        typeof value === "string" ? [path] : Object.entries(value).flatMap(([key, next]) => paths(next, `${path}.${key}`));
    for (const locale of locales) {
        const customers = messages(locale).Admin.Customers.Details.Actions;
        assert.deepEqual(paths(words(locale).Actions).sort(), paths(customers).sort());
    }
    assert.deepEqual(paths(words("ar")).sort(), paths(words("en")).sort());
});
