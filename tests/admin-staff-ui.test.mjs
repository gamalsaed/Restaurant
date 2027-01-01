import assert from "node:assert/strict";
import fs from "node:fs";
import { after, test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, stop } from "./setup.mjs";

const folder = "app/[locale]/(admin)/admin/staff";
const { StaffForm } = await load(`${folder}/_components/staff-form.tsx`);
const { buildStaffFormSchema, getChangedFields, getStaffFormValues } = await load(`${folder}/_utils/staff-form.utils.ts`);
const { getStaffProblem, StaffRequestError } = await load(`${folder}/_services/staff-client.service.ts`);
const { permissions, staffRoles } = await load("lib/permissions.ts");

after(() => stop({ $disconnect() {} }));

const messages = (locale) => JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)));
const render = (element, locale) =>
    renderToStaticMarkup(
        h(NextIntlClientProvider, { locale, messages: messages(locale), timeZone: "UTC", onError: (error) => { throw error; } }, element),
    );
// An old account, from before a phone was needed
const member = { id: "m1", name: "Sara Ali", email: "sara@example.com", phoneNumber: null, role: "cashier", isActive: true, version: "2027-01-01T00:00:00.000Z" };
const names = { name: "name", email: "email", phoneNumber: "phone", role: "role" };
const problems = (values, opened) =>
    (buildStaffFormSchema(names, opened).safeParse(values).error?.issues ?? []).map(({ message }) => message);

test("a new account needs every field, and no role is chosen for them", () => {
    assert.equal(getStaffFormValues().role, "");
    assert.deepEqual(problems(getStaffFormValues()), ["name", "email", "phone", "role"]);
    assert.deepEqual(problems({ name: "Sara Ali", email: "sara@example.com", phoneNumber: "01012345678", role: "cashier" }), []);
});

test("an opened account only checks and sends what changed", () => {
    const values = { ...getStaffFormValues(member), role: "manager" };
    assert.deepEqual(getChangedFields(values, member), ["role"]);
    assert.deepEqual(problems(values, member), []);
    assert.deepEqual(problems({ ...values, phoneNumber: "123" }, member), ["phone"]);
});

test("the form shows what the role can do, in both languages", () => {
    const form = (props, locale) =>
        render(h(StaffForm, { isOwnAccount: false, isSaving: false, error: null, onSave() {}, onCancel() {}, ...props }), locale);
    for (const locale of ["ar", "en"]) {
        const { Staff } = messages(locale).Admin;
        const html = form({ opened: member }, locale);
        assert.ok(html.includes(Staff.permissions.orders.process) && !html.includes(Staff.permissions.orders.cancel));
        assert.ok(!html.includes('type="email"') && !html.includes(Staff.ownRole));
        const added = form({}, locale);
        assert.ok(added.includes('type="email"') && !added.includes('type="password"') && !added.includes(Staff.permissionsTitle));
        assert.ok(form({ opened: { ...member, role: "admin" }, isOwnAccount: true }, locale).includes(Staff.permissions.staff.manage));
    }
});

test("every role, permission and problem has words in both languages", () => {
    const getKeys = (value, path = "") =>
        typeof value === "string" ? [path] : Object.entries(value).flatMap(([key, inner]) => getKeys(inner, `${path}.${key}`));
    const [ar, en] = ["ar", "en"].map((locale) => messages(locale).Admin.Staff);
    assert.deepEqual(getKeys(ar), getKeys(en));
    assert.deepEqual(Object.keys(en.roles), staffRoles);
    assert.deepEqual(getKeys(en.permissions).map((key) => key.slice(1)).sort(), [...permissions].sort());
    for (const [status, code] of [[409, "STAFF_CHANGED"], [409, "EMAIL_TAKEN"], [409, "STAFF_OWN_ACCESS"], [409, "DRIVER_HAS_ACTIVE_DELIVERY"], [401], [403], [404], [500]]) {
        assert.ok(en.problems[getStaffProblem(new StaffRequestError(status, code))], String(code ?? status));
    }
    assert.equal(getStaffProblem(new Error("offline")), "failed");
});
