import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { adminCategories, categoryStatus, prisma, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const { getAdminCategories } = await load("shared/_services/admin-categories.service.ts");

let admin;

const add = (slug, data = {}) => prisma.category.create({ data: { slug, nameAr: slug, ...data } });
const listIds = async () => (await getAdminCategories()).map(({ id }) => id);

before(async () => {
    admin = await signUp({ role: "admin" });
});
beforeEach(() => prisma.category.deleteMany());
after(() => stop(prisma));

test("an empty menu gives an empty list", async () => {
    assert.deepEqual(await getAdminCategories(), []);
});

test("a category has exactly the fields of the contract", async () => {
    const { id, updatedAt } = await add("liver", { nameAr: "الكبدة", nameEn: "Liver", displayOrder: 3 });
    assert.deepEqual(await getAdminCategories(), [
        { id, nameAr: "الكبدة", nameEn: "Liver", displayOrder: 3, isActive: true, updatedAt: updatedAt.toISOString() },
    ]);
});

test("a missing English name stays null", async () => {
    await add("pasta");
    assert.equal((await getAdminCategories())[0].nameEn, null);
});

test("inactive categories are listed too, in their own place", async () => {
    await add("last", { displayOrder: 2 });
    await add("hidden", { displayOrder: 1, isActive: false });
    await add("first");
    assert.deepEqual(
        (await getAdminCategories()).map(({ nameAr, isActive }) => [nameAr, isActive]),
        [["first", true], ["hidden", false], ["last", true]],
    );
});

test("the same order goes to the oldest first, then to the id", async () => {
    const day = (value) => new Date(`2026-01-${value}T10:00:00Z`);
    // Saved in the wrong order, so the row order can't give the right answer by luck
    await add("c", { id: "c", displayOrder: 1, createdAt: day("02") });
    await add("b", { id: "b", displayOrder: 1, createdAt: day("02") });
    await add("z", { id: "z", displayOrder: 1, createdAt: day("01") });
    await add("y", { id: "y", displayOrder: 0, createdAt: day("03") });
    assert.deepEqual(await listIds(), ["y", "z", "b", "c"]);
});

test("the order is by number, not by text", async () => {
    await add("ten", { id: "ten", displayOrder: 10 });
    await add("two", { id: "two", displayOrder: 2 });
    assert.deepEqual(await listIds(), ["two", "ten"]);
});

async function checkAccess(headers, status) {
    // Nothing in the request can open the list
    for (const query of ["", `?role=admin&userId=${admin.id}`]) {
        const result = await adminCategories("GET", query, { headers });
        assert.equal(result.status, status);
        assert.equal(result.headers.get("cache-control"), "private, no-store");
        assert.deepEqual(Object.keys(result.data), status === 200 ? ["success", "data"] : ["error"]);
    }
}

test("only an active admin gets the list from the API", async () => {
    await add("liver");
    await checkAccess({}, 401);
    await checkAccess({ authorization: "Bearer made-up" }, 401);
    await checkAccess({ cookie: "better-auth.session_token=made-up" }, 401);

    const hour = 3_600_000;
    const accounts = [
        [{}, 403],
        [{ role: "driver" }, 403],
        [{ role: "admin", banned: true }, 403],
        [{ role: "admin", banned: true, banExpires: new Date(Date.now() + hour) }, 403],
        [{ role: "admin", archivedAt: new Date() }, 403],
        [{ role: "admin" }, 200],
        [{ role: "admin", banned: true, banExpires: new Date(Date.now() - 1000) }, 200],
    ];
    for (const [data, status] of accounts) {
        const { cookie, bearer } = await signUp(data);
        await checkAccess(cookie, status);
        await checkAccess(bearer, status);
    }
});

test("an expired session and the raw token from the database give 401", async () => {
    const { id, cookie, bearer, rawToken } = await signUp({ role: "admin" });
    await checkAccess({ authorization: `Bearer ${rawToken}` }, 401);
    await prisma.session.updateMany({ where: { userId: id }, data: { expiresAt: new Date(0) } });
    await checkAccess(cookie, 401);
    await checkAccess(bearer, 401);
});

test("an admin who gets banned loses the list with the session still open", async () => {
    const { id, cookie } = await signUp({ role: "admin" });
    await checkAccess(cookie, 200);
    await prisma.user.update({ where: { id }, data: { banned: true } });
    await checkAccess(cookie, 403);
});

test("the API returns what the service returns, an empty list too", async () => {
    const get = async () => (await adminCategories("GET", "", { headers: admin.bearer })).data;
    assert.deepEqual(await get(), { success: true, data: [] });

    await add("second", { nameAr: "الحواوشي", nameEn: "Hawawshi", displayOrder: 2, isActive: false });
    await add("first", { nameAr: "الكبدة", displayOrder: 1 });
    const { success, data } = await get();
    assert.equal(success, true);
    assert.deepEqual(data.map(({ nameAr }) => nameAr), ["الكبدة", "الحواوشي"]);
    assert.deepEqual(data, await getAdminCategories());
});

test("a database failure gives a plain 500", async (t) => {
    t.mock.method(console, "error", () => {});
    await prisma.$executeRaw`ALTER TABLE "Category" RENAME TO "Broken"`;
    const { status, data, headers } = await adminCategories("GET", "", { headers: admin.cookie });
    await prisma.$executeRaw`ALTER TABLE "Broken" RENAME TO "Category"`;
    assert.deepEqual([status, data], [500, { error: "Something went wrong" }]);
    assert.equal(headers.get("cache-control"), "private, no-store");
});

const draft = { nameAr: "الكبدة", nameEn: "Liver" };
const create = (body, headers = admin.bearer) => adminCategories("POST", "", { headers, body });
const rows = () => prisma.category.findMany({ orderBy: { createdAt: "asc" } });

test("an admin adds a category, and it stays saved", async () => {
    const { status, data, headers } = await create({ nameAr: "  الكبدة ", nameEn: " Liver Sandwiches " });
    assert.equal(status, 201);
    assert.equal(headers.get("cache-control"), "private, no-store");
    const { id, updatedAt } = data.data;
    assert.deepEqual(data, {
        success: true,
        data: { id, nameAr: "الكبدة", nameEn: "Liver Sandwiches", displayOrder: 1, isActive: true, updatedAt },
    });
    assert.deepEqual(await getAdminCategories(), [data.data]);
    assert.equal((await rows())[0].slug, "liver-sandwiches");
});

test("an Arabic name alone is enough", async () => {
    for (const nameEn of [undefined, null, "", "   "]) {
        const { status, data } = await create({ nameAr: "المشويات", nameEn });
        assert.equal(status, 201);
        assert.equal(data.data.nameEn, null);
    }
    const slugs = (await rows()).map(({ slug }) => slug);
    assert.equal(new Set(slugs).size, 4);
    for (const slug of slugs) assert.match(slug, /^category-[a-z0-9]{8}$/);
});

test("the slug is always safe in a link", async () => {
    for (const [nameEn, expected] of [
        ["Drinks & 7Up (cold)", "drinks-7up-cold"], ["Crème Brûlée", "creme-brulee"], ["--Extras!!", "extras"],
        ["كبدة", /^category-[a-z0-9]{8}$/], ["🍔 / ?", /^category-[a-z0-9]{8}$/],
    ]) {
        await prisma.category.deleteMany();
        assert.equal((await create({ ...draft, nameEn })).status, 201);
        assert.match((await rows())[0].slug, expected instanceof RegExp ? expected : new RegExp(`^${expected}$`));
    }
});

test("a new category goes after the last one, hidden ones and gaps included", async () => {
    await add("first", { displayOrder: 2 });
    await add("hidden", { displayOrder: 8, isActive: false });
    assert.equal((await create(draft)).data.data.displayOrder, 9);
    assert.equal((await create(draft)).data.data.displayOrder, 10);
});

test("the same name twice, even at the same moment, gives different slugs", async () => {
    const results = await Promise.all(Array.from({ length: 5 }, () => create(draft)));
    assert.deepEqual(results.map(({ status }) => status), [201, 201, 201, 201, 201]);
    const slugs = (await rows()).map(({ slug }) => slug);
    assert.equal(new Set(slugs).size, 5);
    assert.ok(slugs.includes("liver"));
    for (const slug of slugs) assert.match(slug, /^liver(-[a-z0-9]{8})?$/);
});

test("other categories and products don't change", async () => {
    const old = await add("old", { displayOrder: 3, products: { create: { sku: "S1", slug: "p1", nameAr: "ساندوتش" } } });
    const products = await prisma.product.findMany();
    await create(draft);
    assert.deepEqual(await prisma.category.findUnique({ where: { id: old.id } }), old);
    assert.deepEqual(await prisma.product.findMany(), products);
    assert.deepEqual((await getAdminCategories()).map(({ nameAr }) => nameAr), ["old", "الكبدة"]);
    await prisma.product.deleteMany();
});

test("wrong data is refused and nothing is saved", async () => {
    const wrong = [
        undefined, [], "text", {},
        ...[undefined, null, "", "   ", 5, "a".repeat(101), "bad\u0000name", "two\nlines"].map((nameAr) => ({ ...draft, nameAr })),
        ...[5, {}, "a".repeat(101), "bad\u0000name"].map((nameEn) => ({ ...draft, nameEn })),
    ];
    for (const body of wrong) {
        const { status, data, headers } = await create(body);
        assert.deepEqual([status, data], [400, { error: "Invalid data" }], JSON.stringify(body));
        assert.equal(headers.get("cache-control"), "private, no-store");
    }
    assert.deepEqual(await rows(), []);
    assert.equal((await create({ nameAr: "ا".repeat(100), nameEn: "a".repeat(100) })).status, 201);
});

test("the client can't choose the id, the slug, the status or the place", async () => {
    const forged = { id: "mine", slug: "combos", displayOrder: 99, isActive: false, createdAt: "2020-01-01T00:00:00Z", role: "admin", products: { create: {} } };
    assert.equal((await create({ ...draft, ...forged })).status, 201);
    const [saved] = await rows();
    assert.notEqual(saved.id, "mine");
    assert.deepEqual([saved.slug, saved.isActive, saved.displayOrder], ["liver", true, 1]);
    assert.ok(saved.createdAt.getFullYear() > 2020);
});

test("only an active admin adds a category", async () => {
    const refused = async (headers, status) => {
        // The role in the body means nothing, and wrong data doesn't change the answer
        for (const body of [{ ...draft, role: "admin", userId: admin.id }, {}]) {
            const result = await create(body, headers);
            assert.equal(result.status, status);
            assert.deepEqual(Object.keys(result.data), ["error"]);
        }
    };
    await refused({}, 401);
    await refused({ authorization: "Bearer made-up" }, 401);
    await refused({ cookie: "better-auth.session_token=made-up" }, 401);

    const expired = await signUp({ role: "admin" });
    await prisma.session.updateMany({ where: { userId: expired.id }, data: { expiresAt: new Date(0) } });
    await refused(expired.cookie, 401);
    await refused(expired.bearer, 401);

    for (const data of [
        {}, { role: "driver" },
        { role: "admin", banned: true }, { role: "admin", banned: true, banExpires: new Date(Date.now() + 3_600_000) },
        { role: "admin", archivedAt: new Date() },
    ]) {
        const { cookie, bearer } = await signUp(data);
        await refused(cookie, 403);
        await refused(bearer, 403);
    }
    assert.deepEqual(await rows(), []);

    const { cookie, bearer } = await signUp({ role: "admin" });
    assert.equal((await create(draft, cookie)).status, 201);
    assert.equal((await create(draft, bearer)).status, 201);
});

test("a database failure while saving gives a plain 500", async (t) => {
    t.mock.method(console, "error", () => {});
    await prisma.$executeRaw`ALTER TABLE "Category" RENAME TO "Broken"`;
    const { status, data } = await create(draft);
    await prisma.$executeRaw`ALTER TABLE "Broken" RENAME TO "Category"`;
    assert.deepEqual([status, data], [500, { error: "Something went wrong" }]);
    assert.deepEqual(await rows(), []);
});

const update = (id, body, headers = admin.bearer) =>
    adminCategories("PATCH", `?id=${encodeURIComponent(id)}`, { headers, body });
const find = (id) => prisma.category.findUnique({ where: { id } });
// A category with a clear past date, so every save gives it a newer one
const addOld = (slug, data) => add(slug, { nameEn: "Old name", displayOrder: 1, updatedAt: new Date("2026-01-01T10:00:00.123Z"), ...data });
const changes = (category, data = {}) => ({ ...draft, updatedAt: category.updatedAt.toISOString(), ...data });

test("an admin edits a category, and only the names change", async () => {
    const old = await addOld("old-link", { isActive: false, products: { create: { sku: "S1", slug: "p1", nameAr: "ساندوتش" } } });
    const other = await addOld("other");
    const products = await prisma.product.findMany();

    const { status, data, headers } = await update(old.id, changes(old, { nameAr: "  الكبدة ", nameEn: " Liver ", displayOrder: 7 }));
    assert.equal(status, 200);
    assert.equal(headers.get("cache-control"), "private, no-store");
    const saved = await find(old.id);
    // The link stays the same after a rename
    assert.deepEqual(saved, { ...old, nameAr: "الكبدة", nameEn: "Liver", updatedAt: saved.updatedAt });
    assert.ok(saved.updatedAt > old.updatedAt);
    assert.deepEqual(data, {
        success: true,
        data: { id: old.id, nameAr: "الكبدة", nameEn: "Liver", displayOrder: 1, isActive: false, updatedAt: saved.updatedAt.toISOString() },
    });
    assert.deepEqual((await getAdminCategories()).map(({ id }) => id), [old.id, other.id]);
    assert.deepEqual(await find(other.id), other);
    assert.deepEqual(await prisma.product.findMany(), products);
    await prisma.product.deleteMany();
});

test("the English name can be removed, and stays when it isn't sent", async () => {
    let category = await addOld("liver");
    for (const [nameEn, expected] of [[undefined, "Old name"], ["  ", null], ["Back", "Back"], [null, null]]) {
        assert.equal((await update(category.id, changes(category, { nameEn }))).status, 200);
        category = await find(category.id);
        assert.equal(category.nameEn, expected);
    }
});

test("an old copy can't replace newer changes", async () => {
    const old = await addOld("liver");
    const first = await update(old.id, changes(old, { nameAr: "الأول" }));
    assert.equal(first.status, 200);
    const saved = await find(old.id);

    const second = await update(old.id, changes(old, { nameAr: "التاني" }));
    assert.deepEqual([second.status, Object.keys(second.data), second.data.code], [409, ["error", "code"], "CATEGORY_CHANGED"]);
    assert.equal(second.headers.get("cache-control"), "private, no-store");
    assert.deepEqual(await find(old.id), saved);

    // With the new copy it works
    assert.equal((await update(old.id, { ...draft, updatedAt: first.data.data.updatedAt })).status, 200);
});

test("only one of many saves at the same moment wins", async () => {
    const old = await addOld("liver");
    const results = await Promise.all([1, 2, 3, 4, 5].map((number) => update(old.id, changes(old, { nameAr: `اسم ${number}` }))));
    assert.deepEqual(results.map(({ status }) => status).sort(), [200, 409, 409, 409, 409]);
    const winner = results.find(({ status }) => status === 200);
    assert.equal((await find(old.id)).nameAr, winner.data.data.nameAr);
});

test("a missing category gives 404, and nothing is added", async () => {
    const old = await addOld("liver");
    await prisma.category.delete({ where: { id: old.id } });
    for (const id of [old.id, "made-up", "' OR 1=1 --"]) {
        const { status, data } = await update(id, changes(old));
        assert.deepEqual([status, data], [404, { error: "Category not found" }]);
    }
    assert.deepEqual(await rows(), []);
});

test("wrong changes are refused and nothing changes", async () => {
    const old = await addOld("liver");
    const wrong = [
        undefined, [], "text", {},
        ...[undefined, null, "", "   ", 5, "a".repeat(101), "bad\u0000name"].map((nameAr) => changes(old, { nameAr })),
        ...[5, {}, "a".repeat(101)].map((nameEn) => changes(old, { nameEn })),
        ...[undefined, null, "", "yesterday", 5, {}, "2026-13-45T00:00:00Z", "2026-01-01", "0000-01-01T00:00:00Z"].map((updatedAt) => changes(old, { updatedAt })),
    ];
    for (const body of wrong) {
        const { status, data } = await update(old.id, body);
        assert.deepEqual([status, data], [400, { error: "Invalid data" }], JSON.stringify(body));
    }
    for (const query of ["", "?id=", "?id=%20", "?id=%00", `?id=${"a".repeat(300)}`]) {
        const { status } = await adminCategories("PATCH", query, { headers: admin.bearer, body: changes(old) });
        assert.equal(status, 400, query);
    }
    assert.deepEqual(await find(old.id), old);
});

test("the client can't change the id, the slug or the status", async () => {
    const old = await addOld("liver");
    const forged = { id: "mine", slug: "mine", isActive: false, createdAt: "2020-01-01T00:00:00Z", products: { deleteMany: {} } };
    assert.equal((await update(old.id, changes(old, forged))).status, 200);
    const saved = await find(old.id);
    assert.deepEqual([saved.slug, saved.isActive, saved.createdAt], ["liver", true, old.createdAt]);
    assert.equal((await rows()).length, 1);
});

test("only an active admin edits a category", async () => {
    let category = await addOld("liver");
    const refused = async (headers, status) => {
        // A guest can't learn which categories exist either
        for (const [id, body] of [[category.id, changes(category, { role: "admin", userId: admin.id })], [category.id, {}], ["made-up", changes(category)]]) {
            const result = await update(id, body, headers);
            assert.equal(result.status, status);
            assert.deepEqual(Object.keys(result.data), ["error"]);
        }
    };
    await refused({}, 401);
    await refused({ authorization: "Bearer made-up" }, 401);
    await refused({ cookie: "better-auth.session_token=made-up" }, 401);

    const expired = await signUp({ role: "admin" });
    await prisma.session.updateMany({ where: { userId: expired.id }, data: { expiresAt: new Date(0) } });
    await refused(expired.cookie, 401);
    await refused(expired.bearer, 401);

    for (const data of [
        {}, { role: "driver" },
        { role: "admin", banned: true }, { role: "admin", banned: true, banExpires: new Date(Date.now() + 3_600_000) },
        { role: "admin", archivedAt: new Date() },
    ]) {
        const { cookie, bearer } = await signUp(data);
        await refused(cookie, 403);
        await refused(bearer, 403);
    }
    assert.deepEqual(await find(category.id), category);

    const { cookie, bearer } = await signUp({ role: "admin" });
    for (const headers of [cookie, bearer]) {
        assert.equal((await update(category.id, changes(category), headers)).status, 200);
        category = await find(category.id);
    }
});

test("a database failure while editing gives a plain 500", async (t) => {
    t.mock.method(console, "error", () => {});
    const old = await addOld("liver");
    await prisma.$executeRaw`ALTER TABLE "Category" RENAME TO "Broken"`;
    const { status, data } = await update(old.id, changes(old));
    await prisma.$executeRaw`ALTER TABLE "Broken" RENAME TO "Category"`;
    assert.deepEqual([status, data], [500, { error: "Something went wrong" }]);
    assert.deepEqual(await find(old.id), old);
});

const reorder = (body, headers = admin.bearer) => adminCategories("PUT", "", { headers, body });
const savedIds = async () => (await getAdminCategories()).map(({ id }) => id);
const assertOrderConflict = ({ status, data, headers }) => {
    assert.deepEqual([status, Object.keys(data), data.code], [409, ["error", "code"], "CATEGORY_ORDER_CHANGED"]);
    assert.equal(headers.get("cache-control"), "private, no-store");
};

test("the new order is saved as 1, 2, 3 and nothing else changes", async () => {
    const a = await addOld("a", { displayOrder: 0 });
    const b = await addOld("b", { displayOrder: 0, isActive: false });
    const c = await addOld("c", { displayOrder: 40 });

    const { status, data, headers } = await reorder({ ids: [c.id, a.id, b.id], expectedIds: [a.id, b.id, c.id] });
    assert.equal(status, 200);
    assert.equal(headers.get("cache-control"), "private, no-store");
    assert.deepEqual(data, { success: true, data: await getAdminCategories() });
    assert.deepEqual(data.data.map(({ id, displayOrder }) => [id, displayOrder]), [[c.id, 1], [a.id, 2], [b.id, 3]]);
    // The date stays too, so an open edit can still be saved
    assert.deepEqual(await find(a.id), { ...a, displayOrder: 2 });
    assert.deepEqual(await find(b.id), { ...b, displayOrder: 3 });
    assert.equal((await update(a.id, changes(a))).status, 200);
});

test("an order that doesn't match the saved categories is refused", async () => {
    const [a, b] = [await addOld("a"), await addOld("b", { displayOrder: 2 })];
    // The admin's page doesn't know the same categories as the database
    for (const ids of [[a.id], [b.id, a.id, "made-up"], [b.id, "made-up"], ["made-up"]]) {
        assertOrderConflict(await reorder({ ids, expectedIds: ids }));
        assertOrderConflict(await reorder({ ids, expectedIds: ids.toReversed() }));
    }
    const expectedIds = [a.id, b.id];
    const bad = [[], "a", [5, null], ["bad\u0000id"], undefined, null];
    for (const body of [
        undefined, {}, [], { ids: expectedIds }, { expectedIds },
        ...bad.flatMap((ids) => [{ ids, expectedIds }, { ids: expectedIds, expectedIds: ids }]),
        // A category twice, missing or unknown
        ...[[b.id, b.id], [b.id, a.id, a.id], [a.id], [b.id, "made-up"], [b.id, a.id, "made-up"]].map((ids) => ({ ids, expectedIds })),
        { ids: [a.id, a.id], expectedIds: [a.id, a.id] },
    ]) {
        const { status, data } = await reorder(body);
        assert.deepEqual([status, data], [400, { error: "Invalid data" }], JSON.stringify(body));
    }
    assert.deepEqual([await find(a.id), await find(b.id)], [a, b]);
});

test("two admins who saw the same order can't replace each other's move", async () => {
    const other = await signUp({ role: "admin" });
    const [a, b, c] = [await addOld("a"), await addOld("b", { displayOrder: 2 }), await addOld("c", { displayOrder: 3 })];
    const expectedIds = [a.id, b.id, c.id];
    const first = [c.id, a.id, b.id];
    globalThis.revalidatedTags = [];
    assert.equal((await reorder({ ids: first, expectedIds })).status, 200);
    assertOrderConflict(await reorder({ ids: [b.id, a.id, c.id], expectedIds }, other.cookie));
    // Even when both want the same order, the second admin has to see it first
    assertOrderConflict(await reorder({ ids: first, expectedIds }, other.cookie));
    assert.deepEqual(await savedIds(), first);
    assert.equal(globalThis.revalidatedTags.length, 1);

    // After loading the new order it works
    assert.equal((await reorder({ ids: [b.id, c.id, a.id], expectedIds: first }, other.cookie)).status, 200);
    assert.deepEqual(await savedIds(), [b.id, c.id, a.id]);
});

test("only one of many moves at the same moment wins", async () => {
    const all = [];
    for (const [index, slug] of ["a", "b", "c", "d"].entries()) all.push((await addOld(slug, { displayOrder: index + 1 })).id);
    const orders = all.slice(1).map((id) => [id, ...all.filter((other) => other !== id)]);
    const results = await Promise.all(orders.map((ids) => reorder({ ids, expectedIds: all })));
    assert.deepEqual(results.map(({ status }) => status).sort(), [200, 409, 409]);
    assert.deepEqual(await savedIds(), orders[results.findIndex(({ status }) => status === 200)]);
});

test("a category added or removed since then refuses the move", async () => {
    const [a, b] = [await addOld("a"), await addOld("b", { displayOrder: 2 })];
    const move = { ids: [b.id, a.id], expectedIds: [a.id, b.id] };
    const { data: { data: added } } = await create(draft);
    assertOrderConflict(await reorder(move));
    assert.deepEqual(await savedIds(), [a.id, b.id, added.id]);

    await prisma.category.delete({ where: { id: added.id } });
    await prisma.category.delete({ where: { id: b.id } });
    assertOrderConflict(await reorder(move));
    assert.deepEqual(await savedIds(), [a.id]);
});

test("fast moves of one admin each start from the one before, and stop after a failure", async () => {
    const [a, b, c] = [(await addOld("a")).id, (await addOld("b", { displayOrder: 2 })).id, (await addOld("c", { displayOrder: 3 })).id];
    const orders = [[a, b, c], [b, a, c], [b, c, a], [c, b, a]];
    for (const [index, ids] of orders.slice(1).entries()) assert.equal((await reorder({ ids, expectedIds: orders[index] })).status, 200);
    assert.deepEqual(await savedIds(), [c, b, a]);

    // The first of these never arrived, so the one after it can't be saved either
    assertOrderConflict(await reorder({ ids: [a, b, c], expectedIds: [b, c, a] }));
    assert.deepEqual(await savedIds(), [c, b, a]);
});

test("a rename doesn't refuse a move, and a move doesn't refuse a rename", async () => {
    const [a, b] = [await addOld("a"), await addOld("b", { displayOrder: 2 })];
    const renamed = await update(a.id, changes(a));
    assert.equal(renamed.status, 200);
    assert.equal((await reorder({ ids: [b.id, a.id], expectedIds: [a.id, b.id] })).status, 200);
    // The window that was opened before the move
    assert.equal((await update(b.id, changes(b))).status, 200);
    // An old name is still refused after a move
    assert.equal((await update(a.id, changes(a))).data.code, "CATEGORY_CHANGED");
    assert.deepEqual(await savedIds(), [b.id, a.id]);
});

test("only an active admin changes the order", async () => {
    const [a, b] = [await addOld("a"), await addOld("b", { displayOrder: 2 })];
    const move = { ids: [b.id, a.id], expectedIds: [a.id, b.id] };
    const { cookie: expired, id } = await signUp({ role: "admin" });
    await prisma.session.updateMany({ where: { userId: id }, data: { expiresAt: new Date(0) } });
    for (const headers of [{}, { authorization: "Bearer made-up" }, expired]) assert.equal((await reorder(move, headers)).status, 401);
    for (const data of [{}, { role: "driver" }, { role: "admin", banned: true }, { role: "admin", archivedAt: new Date() }]) {
        const { cookie, bearer } = await signUp(data);
        for (const headers of [cookie, bearer]) assert.equal((await reorder({ ...move, role: "admin" }, headers)).status, 403);
    }
    assert.deepEqual([await find(a.id), await find(b.id)], [a, b]);
    assert.equal((await reorder(move, admin.cookie)).status, 200);
});

// ---------- On and off ----------

const setStatus = (id, body, headers = admin.bearer) => categoryStatus(id, { headers, body });
const statusOf = (category, isActive) => ({ isActive, updatedAt: category.updatedAt.toISOString() });

test("an admin turns a category off and on, and nothing else in it changes", async () => {
    const products = { create: [{ sku: "S1", slug: "p1", nameAr: "ساندوتش", isAvailable: true }, { sku: "S2", slug: "p2", nameAr: "بطاطس", isAvailable: false }] };
    const old = await addOld("liver", { products });
    const other = await addOld("other");
    const before = await prisma.product.findMany({ orderBy: { sku: "asc" } });
    let saved = old;
    for (const isActive of [false, true]) {
        globalThis.revalidatedTags = [];
        const { status, data, headers } = await setStatus(old.id, statusOf(saved, isActive));
        assert.equal(status, 200);
        assert.equal(headers.get("cache-control"), "private, no-store");
        assert.ok(new Date(data.data.updatedAt) > saved.updatedAt);
        saved = await find(old.id);
        const { id, nameAr, nameEn, displayOrder } = old;
        assert.deepEqual(data, { success: true, data: { id, nameAr, nameEn, displayOrder, isActive, updatedAt: saved.updatedAt.toISOString() } });
        assert.deepEqual(saved, { ...old, isActive, updatedAt: saved.updatedAt });
        assert.deepEqual(globalThis.revalidatedTags, [["categories", { expire: 0 }]]);
    }
    assert.deepEqual(await prisma.product.findMany({ orderBy: { sku: "asc" } }), before);
    assert.deepEqual(await find(other.id), other);
    await prisma.product.deleteMany();
});

test("the same state again changes nothing, an old copy can't change it back", async () => {
    const old = await addOld("liver");
    const first = await setStatus(old.id, statusOf(old, false));
    // The answer was lost, so the app sends it again with the old date
    const again = await setStatus(old.id, statusOf(old, false));
    assert.deepEqual([again.status, again.data], [200, first.data]);

    const late = await setStatus(old.id, statusOf(old, true));
    assert.deepEqual([late.status, late.data.code], [409, "CATEGORY_CHANGED"]);
    assert.equal((await find(old.id)).isActive, false);
    // A window with the names that was open since before
    assert.equal((await update(old.id, changes(old))).data.code, "CATEGORY_CHANGED");
});

test("two admins decide at once: the same decision counts once", async () => {
    const old = await addOld("liver");
    const both = await Promise.all([admin.bearer, admin.cookie].map((headers) => setStatus(old.id, statusOf(old, false), headers)));
    assert.deepEqual(both.map(({ status }) => status), [200, 200]);
    assert.deepEqual(both[0].data, both[1].data);
});

test("a new status needs a real category, a true or false, and a date, and takes nothing else", async () => {
    const old = await addOld("liver");
    const gone = await setStatus("made-up", statusOf(old, false));
    assert.equal(gone.status, 404);
    for (const body of [
        undefined, [], {}, statusOf(old), { isActive: false },
        ...["false", 0, null].map((isActive) => statusOf(old, isActive)),
        ...[null, "", "yesterday", "0000-01-01T00:00:00Z"].map((updatedAt) => ({ isActive: false, updatedAt })),
    ]) {
        const { status, data } = await setStatus(old.id, body);
        assert.deepEqual([status, data], [400, { error: "Invalid data" }], JSON.stringify(body));
    }
    assert.equal((await setStatus("a".repeat(300), statusOf(old, false))).status, 400);
    assert.deepEqual(await find(old.id), old);

    const forged = { id: "mine", slug: "mine", nameAr: "mine", displayOrder: 99, products: { deleteMany: {} } };
    assert.equal((await setStatus(old.id, { ...statusOf(old, false), ...forged })).status, 200);
    const saved = await find(old.id);
    assert.deepEqual({ ...saved, updatedAt: old.updatedAt }, { ...old, isActive: false });
});

test("only an active admin turns a category on or off", async () => {
    const old = await addOld("liver");
    const { cookie: expired, id } = await signUp({ role: "admin" });
    await prisma.session.updateMany({ where: { userId: id }, data: { expiresAt: new Date(0) } });
    // A guest can't learn which categories exist either
    for (const target of [old.id, "made-up"]) {
        for (const headers of [{}, { authorization: "Bearer made-up" }, expired]) assert.equal((await setStatus(target, statusOf(old, false), headers)).status, 401);
    }
    for (const data of [{}, { role: "driver" }, { role: "admin", banned: true }, { role: "admin", archivedAt: new Date() }]) {
        const { cookie, bearer } = await signUp(data);
        for (const headers of [cookie, bearer]) assert.equal((await setStatus(old.id, { ...statusOf(old, false), role: "admin" }, headers)).status, 403);
    }
    assert.deepEqual(await find(old.id), old);
});

// Every request that changes something goes through the same checks
const mutations = {
    POST: async () => ({ body: draft, done: 201 }),
    PATCH: async () => {
        const old = await addOld(`edit-${crypto.randomUUID()}`);
        return { query: `?id=${old.id}`, body: changes(old), done: 200 };
    },
    PUT: async () => {
        await addOld(`move-${crypto.randomUUID()}`);
        await addOld(`move-${crypto.randomUUID()}`);
        const expectedIds = await savedIds();
        return { body: { ids: expectedIds.toReversed(), expectedIds }, done: 200 };
    },
    "PATCH status": async () => {
        const old = await addOld(`status-${crypto.randomUUID()}`);
        return { path: old.id, body: statusOf(old, false), done: 200 };
    },
};
for (const [method, prepare] of Object.entries(mutations)) {
    const setUp = async () => {
        const { path, query = "", body, done } = await prepare();
        const send = (options) =>
            path ? categoryStatus(path, { body, ...options }) : adminCategories(method, query, { body, ...options });
        const old = await rows();
        const assertRefused = async (options, ...answer) => {
            const { status, data, headers } = await send(options);
            assert.deepEqual([status, data], answer, JSON.stringify(options));
            assert.equal(headers.get("cache-control"), "private, no-store");
            assert.deepEqual(await rows(), old);
        };
        return { send, assertRefused, body, done };
    };

    test(`${method}: another site can't use the admin's cookie`, async () => {
        const { send, assertRefused, done } = await setUp();
        const { cookie } = admin.cookie;
        for (const origin of [undefined, "https://evil.example", "http://localhost:3000.evil.example", "http://localhost:3001", "https://localhost:3000", "null", ""]) {
            await assertRefused({ headers: { cookie, ...(origin !== undefined && { origin }) } }, 403, { error: "Forbidden" });
        }
        assert.equal((await send({ headers: admin.cookie })).status, done);
    });

    test(`${method}: a bad Bearer token never falls back to the cookie`, async () => {
        const { send, assertRefused, done } = await setUp();
        for (const authorization of ["Bearer made-up", `Bearer ${admin.rawToken}`, "Bearer", "bearer x"]) {
            await assertRefused({ headers: { ...admin.cookie, authorization } }, 401, { error: "Unauthorized" });
        }
        const customer = await signUp();
        await assertRefused({ headers: { ...admin.cookie, ...customer.bearer } }, 403, { error: "Forbidden" });
        // A mobile app sends no origin
        assert.equal((await send({ headers: admin.bearer })).status, done);
    });

    test(`${method}: only JSON is read, and only after the admin check`, async () => {
        const { send, assertRefused, body, done } = await setUp();
        const type = (value) => ({ ...admin.cookie, "content-type": value });
        for (const text of ["{", " ", "null", "{}{}"]) await assertRefused({ text, headers: type("application/json") }, 400, { error: "Invalid data" });
        for (const value of ["text/plain", "application/x-www-form-urlencoded", "application/jsonx"]) {
            await assertRefused({ text: JSON.stringify(body), headers: type(value) }, 415, { error: "Only JSON is supported" });
        }
        await assertRefused({ text: "{", headers: { "content-type": "text/plain" } }, 401, { error: "Unauthorized" });
        assert.equal((await send({ text: JSON.stringify(body), headers: type("Application/JSON; charset=utf-8") })).status, done);
    });
}
