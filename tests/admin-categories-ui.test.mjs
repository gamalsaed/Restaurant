import assert from "node:assert/strict";
import fs from "node:fs";
import { after, afterEach, beforeEach, test } from "node:test";
import { environmentManager, QueryClient, QueryClientProvider, QueryObserver } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { createElement as h, Suspense } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { prisma, run, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const folder = "app/[locale]/(admin)/admin/categories";
// First, or Node gives the table a half loaded package that the dialog uses too
await load("shared/components/data-table/data-table.tsx");
const { CategoriesTable } = await load(`${folder}/_components/categories-table.tsx`);
const { default: CategoriesPage, generateMetadata } = await load(`${folder}/page.tsx`);
const { CategoryForm } = await load(`${folder}/_components/category-form.tsx`);
const { CreateCategoryDialog } = await load(`${folder}/_components/create-category-dialog.tsx`);
const { categoriesOptions, reorderCategoriesOptions, saveCategoryOptions } = await load(`${folder}/_hooks/use-categories.ts`);
const { buildCategorySchema } = await load("shared/_schemas/admin-categories.schema.ts");

// No test may reach a real server
const realFetch = globalThis.fetch;
let requests;
let answer;
let client;
beforeEach(() => {
    requests = [];
    globalThis.fetch = async (url, options) => {
        requests.push({ url, ...options });
        return answer();
    };
    environmentManager.setIsServer(() => false);
    // Rendering must show the failure, not start a new load over it
    client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } });
});
afterEach(() => client.clear());
after(() => {
    globalThis.fetch = realFetch;
    return stop(prisma);
});

const messages = (locale) => JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)));

// The part of the page that waits for the admin check
function findProtected(node) {
    if (Array.isArray(node)) return node.map(findProtected).find(Boolean);
    if (!node?.props) return undefined;
    return node.type === Suspense ? node.props.children : findProtected(node.props.children);
}
const openProtected = async (headers) => {
    const { type, props } = findProtected(await CategoriesPage());
    return run(headers, () => type(props));
};

test("only an active admin gets past the heading", async () => {
    const goesTo = (headers, href) => assert.rejects(openProtected(headers), (error) => error.href === href);
    await goesTo({}, "/sign-in");
    await goesTo({ cookie: "better-auth.session_token=made-up" }, "/session-expired");
    for (const data of [{}, { role: "driver" }, { role: "admin", banned: true }, { role: "admin", archivedAt: new Date() }]) {
        await goesTo((await signUp(data)).cookie, "/not-allowed");
    }
    for (const role of ["admin", "user,admin"]) {
        const { id, cookie } = await signUp({ role });
        // This goes to the browser, so only the id
        assert.deepEqual((await openProtected(cookie)).props, { userId: id });
    }
});

test("the page has one heading, with the add button beside it", async () => {
    // Suspense can't wait in this renderer, so only the part outside it is checked
    const page = await CategoriesPage();
    const html = renderToStaticMarkup(
        h(QueryClientProvider, { client }, h(NextIntlClientProvider, { locale: "ar", messages: messages("ar"), timeZone: "UTC" }, page.props.children[0])),
    );
    assert.equal(html.match(/<h1/g).length, 1);
    assert.ok(html.includes("title") && html.includes("subtitle"));
    assert.equal(html.match(/<button/g).length, 1);
    assert.ok(html.includes("إضافة قسم"));
});

test("search engines stay away from the page", async () => {
    assert.deepEqual(await generateMetadata(), { title: "title", robots: { index: false } });
});

test("the texts exist in both languages", () => {
    const keys = (value, path = "") =>
        typeof value === "string" ? [path] : Object.entries(value).flatMap(([key, child]) => keys(child, `${path}.${key}`));
    const [ar, en] = ["ar", "en"].map((locale) => messages(locale).Admin.Categories);
    assert.deepEqual(keys(ar), keys(en));
    assert.equal(ar.title, "أقسام المنيو");
    assert.equal(ar.subtitle, "اسحب القسم لأعلى أو لأسفل لتغيير ترتيبه في واجهة الطلب");
});

const category = {
    id: "category-1", nameAr: "الكبدة", nameEn: "Liver", displayOrder: 12, isActive: true, updatedAt: "2026-12-29T10:00:00.000Z",
};
function render(locale = "ar") {
    const table = h(QueryClientProvider, { client }, h(CategoriesTable, { userId: "admin-1" }));
    return renderToStaticMarkup(h(NextIntlClientProvider, { locale, messages: messages(locale), timeZone: "UTC" }, table));
}
function show(data, locale) {
    client.setQueryData(categoriesOptions("admin-1").queryKey, { success: true, data });
    return render(locale);
}
const texts = (html, tag) =>
    [...html.matchAll(new RegExp(`<${tag} .*?</${tag}>`, "g"))].map(([cell]) => cell.replace(/<[^>]+>/g, "").trim());

test("the table shows the saved values, in both languages", () => {
    assert.deepEqual(texts(show([category]), "th"), ["الترتيب", "الاسم العربي", "English name", "الإجراءات"]);
    assert.deepEqual(texts(show([category], "en"), "th"), ["Order", "Arabic name", "English name", "Actions"]);
    assert.deepEqual(texts(show([category]), "td"), ["12", "الكبدة", "Liver", "عرض"]);
    // Each name keeps its own direction
    assert.ok(show([category]).includes("<bdi>Liver</bdi>") && show([category], "en").includes("<bdi>الكبدة</bdi>"));
});

test("rows stay in the order the server sent, the same order and names included", () => {
    const rows = ["b", "a", "c"].map((id) => ({ ...category, id, nameEn: id, displayOrder: 0 }));
    assert.deepEqual(texts(show(rows), "td").filter((_, index) => index % 4 === 2), ["b", "a", "c"]);
});

test("a missing English name is a dash, and only an inactive category has a badge", () => {
    assert.equal(texts(show([{ ...category, nameEn: null }]), "td")[2], "—");
    for (const [locale, badge] of [["ar", "غير نشط"], ["en", "Inactive"]]) {
        assert.ok(!show([category], locale).includes(badge));
        assert.ok(show([{ ...category, isActive: false }], locale).includes(badge));
    }
});

test("every row has a handle to move it and a button to open it, both with its name", () => {
    const rows = [category, { ...category, id: "category-2", nameAr: "الحواوشي", isActive: false }];
    for (const [locale, label, move] of [["ar", "عرض قسم", "تغيير ترتيب قسم"], ["en", "View category", "Move category"]]) {
        const html = show(rows, locale);
        assert.equal(html.match(/<button/g).length, 4);
        for (const { id } of rows) assert.ok(html.includes(`data-drag-id="${id}"`));
        for (const { nameAr } of rows) assert.ok(html.includes(`aria-label="${move} ${nameAr}`));
        for (const { nameAr } of rows) assert.ok(html.includes(`aria-label="${label} ${nameAr}"`));
        assert.ok(!html.includes("<form"));
    }
});

test("loading, empty and failed each have their own look", async () => {
    assert.match(render(), /aria-busy="true"/);
    assert.ok(show([]).includes("لا توجد أقسام حتى الآن"));
    assert.ok(show([], "en").includes("No categories yet."));

    client.clear();
    answer = () => Response.json({ error: "private detail" }, { status: 403 });
    await client.prefetchQuery(categoriesOptions("admin-1"));
    const html = render("en");
    assert.ok(html.includes('role="alert"') && html.includes("load the categories") && html.includes("Try again"));
    assert.ok(!html.includes("private detail") && !html.includes("No categories yet."));
});

test("the list is asked from our API, and never without a user", async () => {
    answer = () => Response.json({ success: true, data: [category] });
    assert.deepEqual(await client.fetchQuery(categoriesOptions("admin-1")), { success: true, data: [category] });
    assert.equal(requests[0].url, "/api/admin/categories");
    assert.ok(requests[0].signal instanceof AbortSignal);
    // Two accounts on one browser never share the list
    assert.equal(client.getQueryData(categoriesOptions("admin-2").queryKey), undefined);

    const unsubscribe = new QueryObserver(client, categoriesOptions("")).subscribe(() => {});
    assert.equal(requests.length, 1);
    unsubscribe();
});

test("a server failure is tried again, and keeps the old rows", async () => {
    answer = () => Response.json({}, { status: 500 });
    show([category]);
    await client.fetchQuery({ ...categoriesOptions("admin-1"), staleTime: 0, retryDelay: 0 }).catch(() => {});
    assert.equal(requests.length, 3);
    const html = render("en");
    assert.ok(html.includes('role="alert"') && html.includes("الكبدة"));

    // Retry
    answer = () => Response.json({ success: true, data: [{ ...category, nameAr: "الحواوشي" }] });
    await client.fetchQuery({ ...categoriesOptions("admin-1"), staleTime: 0 });
    assert.ok(render("en").includes("الحواوشي") && !render("en").includes('role="alert"'));
});

test("losing access removes the rows without another try", async () => {
    for (const status of [401, 403]) {
        requests = [];
        answer = () => Response.json({}, { status });
        show([category]);
        await client.fetchQuery({ ...categoriesOptions("admin-1"), staleTime: 0, retryDelay: 0 }).catch(() => {});
        assert.equal(requests.length, 1);
        assert.ok(!render("en").includes("الكبدة") && render("en").includes('role="alert"'));
    }
});

const withIntl = (element, locale) =>
    renderToStaticMarkup(h(NextIntlClientProvider, { locale, messages: messages(locale), timeZone: "UTC" }, h(QueryClientProvider, { client }, element)));
const form = (props, locale = "ar") => withIntl(h(CategoryForm, { onSave() {}, isSaving: false, error: null, ...props }), locale);

test("every field in the form has its label", () => {
    for (const [locale, labels] of [
        ["ar", ["الاسم بالعربية", "الاسم بالإنجليزية", "حفظ القسم"]],
        ["en", ["Arabic name", "English name", "Save category"]],
    ]) {
        const html = form({}, locale);
        for (const label of labels) assert.ok(html.includes(label), label);
        const ids = [...html.matchAll(/<label[^>]* for="([^"]+)"/g)].map(([, id]) => id);
        assert.equal(new Set(ids).size, 2);
        for (const id of ids) assert.ok(html.includes(` id="${id}"`));
    }
});

test("while saving the button waits, and a failure is announced", () => {
    const [button] = form({ isSaving: true }).match(/<button[^>]*>/);
    assert.ok(button.includes('aria-busy="true"') && button.includes('aria-disabled="true"'));
    // A really disabled button loses the keyboard focus, and it doesn't come back after a failure
    assert.ok(!button.includes(' disabled=""'));
    assert.ok(!form().includes('role="alert"'));
    assert.match(form({ error: "تعذّر الحفظ" }), /role="alert".*تعذّر الحفظ/);
});

test("the closed window shows only its button", () => {
    const html = withIntl(h(CreateCategoryDialog), "en");
    assert.ok(html.includes("Add category") && html.includes('aria-haspopup="dialog"'));
    assert.ok(!html.includes("<form"));
});

test("every mistake has its own message", () => {
    const schema = buildCategorySchema({
        nameArRequired: "required", tooLong: (max) => `max ${max}`, invalidText: "text",
    });
    const valid = { nameAr: "الكبدة", nameEn: "" };
    assert.deepEqual(schema.parse(valid), { nameAr: "الكبدة", nameEn: null });
    for (const [change, field, message] of [
        [{ nameAr: "  " }, "nameAr", "required"], [{ nameAr: "a".repeat(101) }, "nameAr", "max 100"],
        [{ nameEn: "a".repeat(101) }, "nameEn", "max 100"], [{ nameEn: "a\tb" }, "nameEn", "text"],
    ]) {
        const { error } = schema.safeParse({ ...valid, ...change });
        assert.deepEqual(error.issues.map(({ path, message }) => [path[0], message]), [[field, message]]);
    }
});

test("saving sends the category once and asks for the list again, whatever the answer", async () => {
    const data = { nameAr: "الكبدة", nameEn: null };
    const { updatedAt } = category;
    for (const [opened, method, url, sent] of [
        [undefined, "POST", "/api/admin/categories", data],
        // The date of the copy that was opened, so the server can refuse an old one
        [{ ...category, id: "a&b" }, "PATCH", "/api/admin/categories?id=a%26b", { ...data, updatedAt }],
    ]) {
        for (const status of [200, 403, 404, 409, 500]) {
            requests = [];
            show([category]);
            const body = status === 200 ? { success: true, data: category } : { error: "private detail" };
            answer = () => Response.json(body, { status });
            const save = client.getMutationCache().build(client, saveCategoryOptions(client, opened)).execute(data);
            if (status === 200) assert.deepEqual(await save, body);
            else await assert.rejects(save, (error) => error.cause === status && !error.message.includes("private"));
            assert.equal(requests.length, 1);
            assert.deepEqual([requests[0].method, requests[0].url, JSON.parse(requests[0].body)], [method, url, sent]);
            assert.equal(requests[0].headers["content-type"], "application/json");
            assert.equal(client.getQueryState(categoriesOptions("admin-1").queryKey).isInvalidated, true);
        }
    }
});

test("a move shows right away, moves are sent one by one, and the list is asked for after the last", async () => {
    const { queryKey } = categoriesOptions("admin-1");
    const shown = () => client.getQueryData(queryKey).data.map(({ id, displayOrder }) => id + displayOrder);
    const move = (ids) => client.getMutationCache().build(client, reorderCategoriesOptions(client, "admin-1")).execute(ids);
    show(["a", "b", "c"].map((id, index) => ({ ...category, id, displayOrder: index + 1 })));

    const finish = [];
    answer = () => new Promise((resolve) => finish.push(() => resolve(Response.json({ success: true, data: [] }))));
    const first = move(["b", "a", "c"]);
    const second = move(["b", "c", "a"]);
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.deepEqual(shown(), ["b1", "c2", "a3"]);
    assert.equal(requests.length, 1);
    assert.deepEqual([requests[0].method, requests[0].url, JSON.parse(requests[0].body)], ["PUT", "/api/admin/categories", { ids: ["b", "a", "c"] }]);

    finish[0]();
    await first;
    assert.equal(client.getQueryState(queryKey).isInvalidated, false);
    await new Promise((resolve) => setTimeout(resolve, 20));
    finish[1]();
    await second;
    assert.deepEqual(JSON.parse(requests[1].body), { ids: ["b", "c", "a"] });
    assert.equal(client.getQueryState(queryKey).isInvalidated, true);

    // A failure asks for the list again, and that brings the saved order back
    show([category]);
    answer = () => Response.json({ error: "private detail" }, { status: 409 });
    await assert.rejects(move([category.id]), (error) => error.cause === 409);
    assert.equal(client.getQueryState(queryKey).isInvalidated, true);
});
