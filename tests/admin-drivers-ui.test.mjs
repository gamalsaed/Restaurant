// The drivers list and the form that adds a driver
import assert from "node:assert/strict";
import fs from "node:fs";
import { after, test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, stop } from "./setup.mjs";

const page = "app/[locale]/(admin)/admin/delivery/_components";
const { DriversTable } = await load(`${page}/drivers-table.tsx`);
const { DriverStatistics } = await load(`${page}/driver-statistics.tsx`);
const { CreateDriverForm } = await load(`${page}/create-driver-form.tsx`);
const { adminDriversOptions } = await load("features/admin-drivers/_hooks/use-admin-drivers.ts");
const { adminDriversKeys } = await load("features/admin-drivers/_utils/admin-drivers-query.utils.ts");

after(() => stop({ $disconnect() {} }));

const locales = ["en", "ar"];
const messages = (locale) => JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)));
const words = (locale) => messages(locale).Admin.Drivers;
const render = (locale, element) =>
    renderToStaticMarkup(h(NextIntlClientProvider, { locale, messages: messages(locale), timeZone: "UTC" }, element));
const getText = (html) =>
    html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

const driver = (data) => ({
    id: "d1", number: 7, name: "كريم", username: "karim", email: "karim@example.com", phoneNumber: "01012345678",
    accountStatus: "ACTIVE", availability: "BUSY", activeCount: 1, deliveredCount: 4, failedCount: 2, ...data,
});
const table = (locale, props) =>
    render(locale, h(DriversTable, {
        drivers: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0, hasNextPage: false, hasPreviousPage: false },
        onPageChange() {}, filters: { page: 1, limit: 10 }, isLoading: false, isFetching: false, isError: false, onRetry() {}, ...props,
    }));

test("a row shows the code, the status, the availability and a link that remembers the list", () => {
    for (const locale of locales) {
        const html = table(locale, {
            drivers: [driver(), driver({ id: "d2", number: 8, username: null, phoneNumber: null })],
            filters: { page: 2, limit: 10, status: "SUSPENDED" },
        });
        const text = getText(html);
        for (const part of ["DRV-007", "DRV-008", "karim", "karim@example.com", words(locale).Availability.BUSY, messages(locale).Admin.Customers.Status.ACTIVE]) {
            assert.ok(text.includes(part), `${locale}: ${part}`);
        }
        assert.ok(html.includes('href="/admin/delivery/d1?page=2&amp;status=SUSPENDED"'));
    }
});

test("an empty list says why it is empty", () => {
    for (const locale of locales) {
        const t = words(locale).Table;
        for (const [filters, message] of [
            [{}, t.noDrivers],
            [{ status: "ARCHIVED" }, t.noArchived],
            [{ status: "SUSPENDED" }, t.noMatches],
            [{ search: "nobody" }, t.noMatches],
        ]) {
            assert.ok(getText(table(locale, { filters: { page: 1, limit: 10, ...filters } })).includes(message), message);
        }
        const beyond = { page: 3, limit: 10, total: 4, totalPages: 1, hasNextPage: false, hasPreviousPage: true };
        assert.ok(getText(table(locale, { pagination: beyond })).includes(t.emptyPage));
    }
});

test("loading shows no empty message, and a failure offers another try", () => {
    const t = words("en").Table;
    assert.ok(!getText(table("en", { drivers: undefined, pagination: undefined, isLoading: true })).includes(t.noDrivers));
    const failed = getText(table("en", { drivers: undefined, pagination: undefined, isError: true }));
    assert.ok(failed.includes(t.error));
    assert.ok(failed.includes(messages("en").DataTable.retry));
});

test("the statistics show the numbers, a wait, or a dash", () => {
    const statistics = { totalDrivers: 12, availableDrivers: 5, suspendedDrivers: 1 };
    const show = (props) => render("en", h(DriverStatistics, { timeZone: "UTC", isError: false, ...props }));
    for (const number of ["12", "05", "01"]) assert.ok(getText(show({ statistics })).includes(number), number);
    assert.ok(show({ statistics: undefined }).includes('aria-busy="true"'));
    assert.ok(getText(show({ statistics: undefined, isError: true })).includes("—"));
});

test("while another list loads, only this admin's last answer is kept, and its rows are marked as old", () => {
    const query = { page: 1, limit: 10 };
    const before = { data: [driver()] };
    const keep = (userId, next) =>
        adminDriversOptions(userId, next).placeholderData(before, { queryKey: adminDriversKeys.list("a", query) });
    assert.equal(keep("a", { ...query, page: 2 }).isOtherList, false);
    assert.equal(keep("a", { ...query, search: "sami" }).isOtherList, true);
    assert.equal(keep("a", { ...query, status: "ARCHIVED" }).isOtherList, true);
    assert.equal(keep("b", query), undefined);
});

test("the new driver form labels every field and hides both passwords", () => {
    for (const locale of locales) {
        const t = words(locale).Create;
        const html = render(locale, h(CreateDriverForm, { isSaving: false, onSave() {}, onCancel() {} }));
        const text = getText(html);
        for (const label of [t.name, t.username, t.email, t.phoneNumber, t.password, t.confirmPassword]) {
            assert.ok(text.includes(label), `${locale}: ${label}`);
        }
        const inputs = html.match(/<input[^>]*>/g);
        assert.equal(inputs.length, 6);
        for (const input of inputs) assert.ok(html.includes(`for="${input.match(/ id="([^"]+)"/)[1]}"`), input);
        const hidden = inputs.filter((input) => input.includes('type="password"'));
        assert.equal(hidden.length, 2);
        for (const input of hidden) assert.match(input, /autocomplete="new-password"/i);
    }
});
