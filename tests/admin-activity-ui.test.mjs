import assert from "node:assert/strict";
import fs from "node:fs";
import { after, test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, stop } from "./setup.mjs";

const folder = "app/[locale]/(admin)/admin/activity";
const { ActivityEvent } = await load(`${folder}/_components/activity-event.tsx`);
const { activityUrlParsers, getEntityHref, toActivityFilters } = await load(`${folder}/_utils/activity.utils.ts`);
const { activityActions, activityEntities, activityFields } = await load("shared/_schemas/admin-activity.schema.ts");
const { getActivitySources } = await load("shared/_utils/admin-activity.utils.ts");

after(() => stop({ $disconnect() {} }));

const messages = (locale) => JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)));
const item = {
    id: "audit:1", createdAt: "2026-06-10T10:00:00.000Z", action: "UPDATED", entity: "PRODUCT", entityId: "p1", entityName: "كفتة",
    actor: { name: "Sara", role: "menu_manager" }, isAutomatic: false, changes: [],
};
// Without the marks that keep a name in its place, and without the tags
const text = (changes, locale = "en") =>
    renderToStaticMarkup(
        h(
            NextIntlClientProvider,
            { locale, messages: messages(locale), timeZone: "UTC", onError: (error) => { throw error; } },
            h(ActivityEvent, { item: { ...item, ...changes }, timeZone: "Africa/Cairo", currency: "EGP" }),
        ),
    ).replace(/[\u2068\u2069]/g, "");

test("a change reads like a sentence, in both languages", () => {
    const changes = [
        { field: "price", from: "100.00", to: "120.00" },
        { field: "price", item: { nameAr: "كبير", nameEn: "Large" }, from: null, to: "70.00" },
        { field: "discountPercent", from: 10, to: null },
        { field: "phoneNumber", from: null, to: null },
        { field: "isAvailable", from: true, to: false },
        { field: "role", from: "cashier", to: "manager" },
        { field: "orderStatus", from: "PENDING", to: "IN_PROGRESS" },
    ];
    const ar = text({ changes }, "ar");
    for (const part of ["تعديل منتج", "كفتة", "بواسطة Sara · مسؤول منيو", "السعر: من 100 ج.م إلى 120 ج.م", "السعر (كبير): 70 ج.م", "نسبة الخصم: أُزيل، وكان 10%", "تم تغيير: رقم الهاتف", "متاح: من نعم إلى لا"]) {
        assert.ok(ar.includes(part), part);
    }
    const en = text({ changes });
    for (const part of ["Product edited", "By Sara · Menu manager", "Changed: Phone number", "Role: from Cashier to Manager", "Status: from Pending to In progress"]) {
        assert.ok(en.includes(part), part);
    }
    // Three hours ahead in the summer
    assert.ok(en.includes("13:00"));
});

test("an automatic event and a deleted account aren't mixed up", () => {
    assert.ok(text({ actor: null, isAutomatic: true }).includes("Automatic"));
    assert.ok(text({ actor: null }).includes("Deleted account"));
});

test("a name can't add anything to the page", () => {
    assert.ok(!text({ entityName: "<script>x</script>", actor: { name: "<b>x</b>", role: null } }).match(/<script|<b>x/));
});

test("every action, entity and field has words in both languages", () => {
    const getKeys = (value, path = "") =>
        typeof value === "string" ? [path] : Object.entries(value).flatMap(([key, inner]) => getKeys(inner, `${path}.${key}`));
    const [ar, en] = ["ar", "en"].map((locale) => messages(locale).Admin.Activity);
    assert.deepEqual(getKeys(ar), getKeys(en));
    assert.deepEqual(Object.keys(en.actions).sort(), [...activityActions].sort());
    assert.deepEqual(Object.keys(en.entities).sort(), [...activityEntities].sort());
    assert.deepEqual(Object.keys(en.fields).sort(), Object.keys(activityFields).sort());
    const shown = [...activityActions.filter((action) => !action.endsWith("_CHANGED") || action === "ORDER_DRIVER_CHANGED"), "ORDER_ASSIGNMENT_CANCELLED"];
    assert.deepEqual(Object.keys(en.titles).sort(), shown.sort());
});

test("a link with bad or swapped filters still opens the page", () => {
    const parse = (values) =>
        toActivityFilters(Object.fromEntries(Object.entries(activityUrlParsers).map(([name, parser]) => [name, values[name] ? parser.parse(values[name]) : null])));
    const none = { staffId: undefined, from: undefined, to: undefined, action: undefined, entity: undefined };
    assert.deepEqual(parse({ action: "DELETED", entity: "x", from: "2026-02-30", staffId: "a b" }), none);
    assert.deepEqual(parse({ from: "2026-06-10", to: "2026-06-09" }), { ...none, from: "2026-06-10" });
    assert.deepEqual(parse({ action: "PRICE_CHANGED", entity: "PRODUCT" }), { ...none, action: "PRICE_CHANGED", entity: "PRODUCT" });
});

test("only the tables that can have it are asked", () => {
    assert.deepEqual(getActivitySources({}), ["audit", "combo", "order"]);
    assert.deepEqual(getActivitySources({ entity: "COMBO" }), ["audit", "combo"]);
    assert.deepEqual(getActivitySources({ entity: "COMBO", action: "PRICE_CHANGED" }), ["audit"]);
    assert.deepEqual(getActivitySources({ entity: "ORDER", action: "COMBO_READY" }), []);
});

test("each thing links to its page", () => {
    const href = (entity, entityId = "x") => getEntityHref({ ...item, entity, entityId });
    assert.deepEqual(
        ["PRODUCT", "COMBO", "ORDER", "CUSTOMER", "DRIVER", "SETTINGS"].map((entity) => href(entity)),
        ["/admin/menu/x", "/admin/menu/x", "/admin/orders/x", "/admin/customers/x", "/admin/delivery/x", "/admin/settings"],
    );
    assert.equal(href("CATEGORY", null), "/admin/categories");
    assert.equal(href("COUPON"), "/admin/coupons");
    assert.equal(href("HOME", null), "/admin/home");
});
