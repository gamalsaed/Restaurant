import assert from "node:assert/strict";
import fs from "node:fs";
import { after, test } from "node:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, stop } from "./setup.mjs";

const page = "app/[locale]/(admin)/admin/customers";
const details = `${page}/[customerId]/_components`;
const { AccountBadge } = await load(`${page}/_components/account-badge.tsx`);
const { CustomersTable } = await load(`${page}/_components/customers-table.tsx`);
const { CustomerStatistics } = await load(`${page}/_components/customer-statistics.tsx`);
const { CustomerDetails } = await load(`${details}/customer-details.tsx`);
const { CustomerAccountCard } = await load(`${details}/customer-account-card.tsx`);
const { AccountActionForm } = await load(`${details}/account-action-form.tsx`);
const { AlertDialog } = await load("components/ui/alert-dialog.tsx");
const { adminCustomersKeys: keys } = await load("features/admin-customers/_utils/admin-customers-query.utils.ts");

after(() => stop({ $disconnect() {} }));

const locales = ["en", "ar"];
const messages = (locale) => JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)));
const words = (locale) => messages(locale).Admin.Customers;
const client = new QueryClient();
const render = (locale, element) =>
    renderToStaticMarkup(
        h(NextIntlClientProvider, { locale, messages: messages(locale), timeZone: "UTC" },
            h(QueryClientProvider, { client }, h(NuqsTestingAdapter, { searchParams: "?page=2&status=ARCHIVED" }, element))),
    );
const getText = (html) =>
    html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
// The words on each button, and whether it can be used
const buttons = (html) =>
    (html.match(/<button.*?<\/button>/g) ?? []).map((button) => [getText(button), !/ (aria-)?disabled="(true)?"/.test(button)]);

const customer = (data) => ({
    id: "c1", number: 7, name: "سارة", email: "sara@example.com", phoneNumber: "01012345678", version: "2026-06-27T12:00:00.000Z",
    accountStatus: "ACTIVE", suspension: null, createdAt: "2026-06-01T10:00:00.000Z", archivedAt: null, canManage: true, addresses: [], ...data,
});
const suspended = customer({ accountStatus: "SUSPENDED", suspension: { reason: "Fake orders", until: null } });
const archived = customer({ accountStatus: "ARCHIVED", archivedAt: "2026-06-20T10:00:00.000Z" });
const card = (locale, data) =>
    render(locale, h(CustomerAccountCard, { userId: "a", customer: data, onReload: async () => data, listHref: "/admin/customers" }));

test("each status has its own badge in both languages", () => {
    for (const locale of locales) {
        for (const status of ["ACTIVE", "SUSPENDED", "ARCHIVED"]) {
            assert.equal(getText(render(locale, h(AccountBadge, { status }))), words(locale).Status[status]);
        }
    }
});

test("both languages have the same customer texts", () => {
    const paths = (value, path = "") =>
        typeof value === "string" ? [path] : Object.entries(value).flatMap(([key, next]) => paths(next, `${path}.${key}`));
    assert.deepEqual(paths(words("ar")).sort(), paths(words("en")).sort());
});

test("the account card turns on only what the status allows", () => {
    for (const locale of locales) {
        const t = words(locale).Details.Account;
        const [edit, suspend, reactivate, archive, restore] = [t.edit, t.suspend, t.reactivate, t.archive, t.restore];
        assert.deepEqual(buttons(card(locale, customer())), [[messages(locale).Admin.Tools.reset, true], [edit, true], [suspend, true], [reactivate, false], [archive, true]]);
        assert.deepEqual(buttons(card(locale, suspended)), [[edit, true], [suspend, false], [reactivate, true], [archive, true]]);
        assert.deepEqual(buttons(card(locale, archived)), [
            [edit, false], [suspend, false], [reactivate, false], [archive, false], [restore, true],
        ]);
    }
});

test("an account with another role shows why everything is off", () => {
    for (const data of [customer(), suspended, archived]) {
        const html = card("en", { ...data, canManage: false });
        assert.ok(buttons(html).every(([, isOn]) => !isOn));
        assert.ok(getText(html).includes(words("en").Details.Account.notManageable));
    }
});

test("only active accounts can request recovery, without a password field", () => {
    for (const locale of locales) {
        for (const data of [customer(), suspended, archived]) {
            const text = getText(card(locale, data));
            assert.equal(text.includes(messages(locale).Admin.Tools.reset), data.accountStatus === "ACTIVE");
            assert.doesNotMatch(card(locale, data), /type="password"/i);
        }
    }
});

const rows = [
    { id: "c1", number: 7, name: "سارة", email: "sara@example.com", phoneNumber: null, accountStatus: "SUSPENDED", ordersCount: 0, lastOrderAt: null, createdAt: "2026-06-01T10:00:00.000Z" },
];
const table = (locale, data) =>
    render(locale, h(CustomersTable, {
        customers: data,
        pagination: { page: 1, limit: 10, total: data?.length ?? 0, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
        onPageChange() {}, hasActiveFilters: false, filters: { page: 2, limit: 10, status: "SUSPENDED" },
        isLoading: false, isFetching: false, isError: false, onRetry() {}, timeZone: "Africa/Cairo",
    }));

test("the list shows the code, the status and a link that remembers the page", () => {
    for (const locale of locales) {
        const html = table(locale, rows);
        assert.ok(getText(html).includes("CUS-007"));
        assert.ok(getText(html).includes(words(locale).Status.SUSPENDED));
        assert.ok(html.includes('href="/admin/customers/c1?page=2&amp;status=SUSPENDED"'));
        assert.ok(getText(table(locale, [])).includes(words(locale).Table.noCustomers));
    }
});

test("the statistics show the numbers, or a dash when they can't be loaded", () => {
    const statistics = { totalCustomers: 12, activeCustomers: 9, suspendedCustomers: 3 };
    const show = (props) => getText(render("en", h(CustomerStatistics, { timeZone: "UTC", ...props })));
    for (const number of ["12", "09", "03"]) assert.ok(show({ statistics, isError: false }).includes(number), number);
    assert.ok(show({ isError: true }).includes("—"));
});

test("an archived customer's page says so and links back to the same list", () => {
    client.setQueryData(keys.detail("a", "c1"), {
        success: true,
        data: { ...archived, suspension: { reason: "Fake orders", until: null } },
    });
    for (const locale of locales) {
        const html = render(locale, h(CustomerDetails, { userId: "a", customerId: "c1", timeZone: "Africa/Cairo", currency: "EGP" }));
        const text = getText(html);
        const t = words(locale).Details;
        for (const part of [t.Notice.archived, t.Notice.wasSuspended, "Fake orders", t.Orders.loading, t.Addresses.empty]) {
            assert.ok(text.includes(part), `${locale}: ${part}`);
        }
        assert.ok(html.includes('href="/admin/customers?page=2&amp;status=ARCHIVED"'));
    }
});

test("one admin's customer is never drawn for another", () => {
    const text = getText(render("en", h(CustomerDetails, { userId: "b", customerId: "c1", timeZone: "UTC", currency: "EGP" })));
    assert.ok(!text.includes("sara@example.com"));
});

const form = (props, locale = "en") =>
    render(locale, h(AlertDialog, { open: true },
        h(AccountActionForm, { isPending: false, isStale: false, needsCheck: false, isReloading: false, onConfirm() {}, onReload() {}, ...props })));

test("each confirmation names the customer, and archiving starts switched off", () => {
    for (const locale of locales) {
        const t = words(locale).Details.Actions;
        for (const [action, reviewed, isOn] of [
            ["suspend", customer(), true],
            ["reactivate", suspended, true],
            ["archive", customer(), false],
            ["restore", archived, true],
        ]) {
            const html = form({ action, reviewed }, locale);
            for (const part of [t[action].title, "سارة", "CUS-007", words(locale).Status[reviewed.accountStatus]]) {
                assert.ok(getText(html).includes(part), `${action}: ${part}`);
            }
            assert.deepEqual(buttons(html).filter(([label]) => label === t[action].confirm), [[t[action].confirm, isOn]]);
        }
    }
});

test("a stale or unconfirmed change offers another look instead of sending again", () => {
    const t = words("en").Details.Actions;
    const stale = form({ action: "archive", reviewed: customer(), isStale: true, error: t.errors.stale });
    assert.ok(getText(stale).includes(t.errors.stale));
    assert.deepEqual(buttons(stale).map(([label]) => label).filter(Boolean), [t.review, t.cancel]);
    const lost = form({ action: "archive", reviewed: customer(), needsCheck: true });
    assert.deepEqual(buttons(lost).map(([label]) => label).filter(Boolean), [t.check, t.cancel]);
});
