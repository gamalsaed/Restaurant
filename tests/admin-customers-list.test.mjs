import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import {
    accountAction,
    actions,
    addCustomer,
    assertPrivate,
    customerOrders,
    editCustomer,
    getCustomer,
    listCustomers,
} from "./admin-customers.helpers.mjs";
import { addOrder, prisma, signUp } from "./helpers.mjs";
import { stop } from "./setup.mjs";

let admin;
const people = {};
const at = (day) => new Date(`2026-01-${String(day).padStart(2, "0")}T10:00:00.000Z`);

const list = async (params = {}) => {
    const result = await listCustomers(`?${new URLSearchParams(params)}`, { headers: admin.cookie });
    assert.equal(result.status, 200, JSON.stringify(params));
    assertPrivate(result);
    return result.data;
};
const names = async (params) => (await list(params)).data.map(({ name }) => name);
const only = (...keys) => keys.map((key) => people[key].name);

// Newest first. The two ties joined at the same moment, so the higher number wins
const everyone = ["tieSecond", "tieFirst", "wildcard", "alsoDriver", "alsoAdmin", "expired", "temporary", "suspended", "english", "arabic"];
const statistics = { totalCustomers: 10, activeCustomers: 8, suspendedCustomers: 2 };

before(async () => {
    admin = await signUp({ role: "admin" });
    const add = async (key, day, data) => {
        people[key] = await addCustomer({ email: `${key.toLowerCase()}@list.test`, createdAt: at(day), ...data });
    };
    await add("arabic", 1, { name: "أحمد محمود", phoneNumber: "01011112222" });
    await add("english", 2, { name: "Sara Ibrahim", phoneNumber: "01233334444" });
    await add("suspended", 3, { name: "Omar Stopped", banned: true, banReason: "Abuse" });
    await add("temporary", 4, { name: "Temporary Ban", banned: true, banExpires: new Date(Date.now() + 3_600_000) });
    await add("expired", 5, { name: "Ended Ban", banned: true, banExpires: new Date(Date.now() - 1000) });
    await add("archived", 6, { name: "Nada Gone", archivedAt: at(20) });
    await add("archivedBanned", 7, { name: "Banned Gone", archivedAt: at(20), banned: true });
    await add("alsoAdmin", 8, { name: "Two Roles", role: "user,admin" });
    await add("alsoDriver", 9, { name: "Driver Too", role: "driver,user" });
    await add("wildcard", 10, { name: "50%_off\\ Person" });
    await add("tieFirst", 11, { name: "Tie One" });
    await add("tieSecond", 11, { name: "Tie Two" });
    // Not customers, "superuser" only ends like one
    for (const [key, role] of [["onlyAdmin", "admin"], ["onlyDriver", "driver"], ["noRole", null], ["similar", "superuser"]]) {
        await add(key, 12, { name: `Not ${key}`, role });
    }

    for (const [month, status] of [["02", "DELIVERED"], ["03", "CANCELLED"], ["04", "PENDING"]]) {
        await addOrder(people.english.id, { status, createdAt: new Date(`2026-${month}-01T10:00:00.000Z`) });
    }
});
after(() => stop(prisma));

test("the default list has active and suspended customers of any role mix, newest first", async () => {
    const result = await list({ limit: 100 });
    assert.deepEqual(Object.keys(result), ["success", "data", "pagination", "statistics"]);
    assert.deepEqual(result.data.map(({ name }) => name), only(...everyone));
    assert.deepEqual(result.statistics, statistics);
});

test("a row has these fields and nothing private", async () => {
    const [row] = (await list({ search: "sara" })).data;
    const { id, number, email, phoneNumber, name } = people.english;
    assert.deepEqual(row, {
        id, number, name, email, phoneNumber,
        accountStatus: "ACTIVE",
        ordersCount: 3,
        lastOrderAt: "2026-04-01T10:00:00.000Z",
        createdAt: at(2).toISOString(),
    });
});

test("customers without orders or a phone are listed with zero and null", async () => {
    const [row] = (await list({ search: "50%" })).data;
    assert.deepEqual([row.phoneNumber, row.ordersCount, row.lastOrderAt], [null, 0, null]);
});

test("each status filter shows its own accounts, and an ended ban counts as active", async () => {
    const active = everyone.filter((key) => key !== "temporary" && key !== "suspended");
    assert.deepEqual(await names({ status: "ACTIVE", limit: 100 }), only(...active));
    assert.deepEqual(await names({ status: "SUSPENDED" }), only("temporary", "suspended"));
    const archived = await list({ status: "ARCHIVED" });
    assert.deepEqual(archived.data.map((row) => [row.name, row.accountStatus]), [
        [people.archivedBanned.name, "ARCHIVED"],
        [people.archived.name, "ARCHIVED"],
    ]);
    const rows = (await list({ limit: 100 })).data;
    assert.equal(rows.find(({ id }) => id === people.expired.id).accountStatus, "ACTIVE");
});

test("search finds Arabic and English names, emails in any case and part of a phone", async () => {
    for (const [search, key] of [["أحمد", "arabic"], ["محمود", "arabic"], ["IBRA", "english"], ["ENGLISH@List", "english"], ["3333", "english"]]) {
        assert.deepEqual(await names({ search }), only(key), search);
    }
});

test("search and status work together, and archived accounts show only when asked for", async () => {
    assert.deepEqual(await names({ search: "ban", status: "ACTIVE" }), only("expired"));
    assert.deepEqual(await names({ search: "ban", status: "SUSPENDED" }), only("temporary"));
    assert.deepEqual(await names({ search: "ban", status: "ARCHIVED" }), only("archivedBanned"));
    assert.deepEqual(await names({ search: "nada" }), []);
    assert.deepEqual(await names({ search: "nada", status: "ARCHIVED" }), only("archived"));
});

test("% _ and \\ are normal characters in a search", async () => {
    for (const search of ["%", "_", "\\", "50%_off\\"]) assert.deepEqual(await names({ search }), only("wildcard"), search);
});

test("pages add up, keep one order and handle the end", async () => {
    const first = await list({ limit: 3 });
    assert.deepEqual(first.pagination, { page: 1, limit: 3, total: 10, totalPages: 4, hasNextPage: true, hasPreviousPage: false });
    const seen = [];
    for (let page = 1; page <= 4; page++) seen.push(...(await names({ limit: 3, page })));
    assert.deepEqual(seen, only(...everyone));
    const beyond = await list({ limit: 3, page: 5 });
    assert.deepEqual([beyond.data, beyond.pagination.total, beyond.pagination.hasNextPage], [[], 10, false]);
});

test("an empty result still has the statistics of everyone", async () => {
    const result = await list({ search: "no-such-person" });
    assert.deepEqual([result.data, result.pagination.total, result.pagination.totalPages], [[], 0, 0]);
    assert.deepEqual(result.statistics, statistics);
    for (const params of [{ status: "ARCHIVED" }, { status: "SUSPENDED" }, { search: "sara", page: 2 }]) {
        assert.deepEqual((await list(params)).statistics, statistics);
    }
});

test("bad query parameters give 400 and name the field", async () => {
    for (const [field, value] of [
        ["page", "0"], ["page", "-1"], ["page", "1.5"], ["page", "abc"], ["limit", "0"], ["limit", "101"],
        ["status", "ALL"], ["status", "active"], ["status", "DELETED"], ["search", "a".repeat(101)], ["search", "a\0b"],
    ]) {
        const result = await listCustomers(`?${new URLSearchParams({ [field]: value })}`, { headers: admin.cookie });
        assert.equal(result.status, 400, `${field}=${value}`);
        assert.ok(result.data.fields[field], `${field}=${value}`);
        assertPrivate(result);
    }
    const tooFar = await listCustomers("?page=2147483647&limit=100", { headers: admin.cookie });
    assert.equal(tooFar.status, 400);
});

// Last, because these accounts would change the lists above
test("only an active admin gets in, on every customer endpoint", async () => {
    const target = people.english.id;
    const requests = (headers) => [
        listCustomers("", { headers }),
        getCustomer(target, { headers }),
        customerOrders(target, "", { headers }),
        editCustomer(target, { headers, body: { name: "Changed", expected: { name: "Sara Ibrahim", phoneNumber: null } } }),
        ...actions.map((action) => accountAction(action, target, { headers, body: {} })),
    ];
    const refused = async (headers, status) => {
        for (const request of requests(headers)) {
            const result = await request;
            assert.equal(result.status, status);
            assert.deepEqual(Object.keys(result.data), ["error"]);
            assertPrivate(result);
        }
    };
    const start = await prisma.user.findUnique({ where: { id: target } });

    await refused({}, 401);
    await refused({ authorization: "Bearer made-up" }, 401);
    for (const data of [
        undefined,
        { role: "driver" },
        { role: null },
        { role: "administrator" },
        { role: "admin", banned: true },
        { role: "admin", archivedAt: new Date() },
    ]) {
        const user = await signUp(data);
        await refused(user.cookie, 403);
        await refused(user.bearer, 403);
    }
    assert.deepEqual(await prisma.user.findUnique({ where: { id: target } }), start);

    for (const headers of [admin.cookie, admin.bearer]) assert.equal((await listCustomers("", { headers })).status, 200);
});
