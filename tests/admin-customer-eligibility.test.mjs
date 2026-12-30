import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import {
    accountAction,
    actionBody,
    actions,
    addCustomer,
    assertPrivate,
    customerOrders,
    editCustomer,
    getCustomer,
    listCustomers,
    snapshot,
} from "./admin-customers.helpers.mjs";
import { prisma, signUp } from "./helpers.mjs";
import { stop } from "./setup.mjs";

let admin;
const customers = {};
// Everyone who has anything to do with deliveries
const drivers = [];

const add = async (data, hasProfile = false) => {
    const account = await addCustomer(data);
    if (hasProfile) await prisma.driverProfile.create({ data: { userId: account.id } });
    return account;
};

before(async () => {
    admin = await signUp({ role: "admin" });
    customers.plain = await add({ name: "Plain Customer" });
    // "non_driver" only ends like the driver role
    customers.lookalike = await add({ name: "Not A Driver", role: "user,non_driver" });
    customers.suspended = await add({ name: "Stopped Customer", banned: true });
    customers.archived = await add({ name: "Gone Customer", archivedAt: new Date() });

    for (const [kind, role, hasProfile] of [
        ["Only", "driver", true],
        ["UserFirst", "user,driver", true],
        ["DriverFirst", "driver,user", true],
        ["ProfileWithoutRole", "user", true],
        ["RoleWithoutProfile", "driver,user", false],
    ]) {
        for (const [state, data] of [["active", {}], ["suspended", { banned: true }], ["archived", { archivedAt: new Date() }]]) {
            drivers.push(await add({ ...data, role, name: `Courier ${kind} ${state}` }, hasProfile));
        }
    }
});
after(() => stop(prisma));

const list = async (params = {}) => {
    const result = await listCustomers(`?${new URLSearchParams({ limit: 100, ...params })}`, { headers: admin.cookie });
    assert.equal(result.status, 200);
    assertPrivate(result);
    return result.data;
};
const names = async (params) => (await list(params)).data.map(({ name }) => name).sort();
const only = (...keys) => keys.map((key) => customers[key].name).sort();

test("driver accounts are in no list, search or page", async () => {
    assert.deepEqual(await names(), only("plain", "lookalike", "suspended"));
    assert.deepEqual(await names({ status: "ACTIVE" }), only("plain", "lookalike"));
    assert.deepEqual(await names({ status: "SUSPENDED" }), only("suspended"));
    assert.deepEqual(await names({ status: "ARCHIVED" }), only("archived"));
    for (const status of [{}, { status: "ACTIVE" }, { status: "SUSPENDED" }, { status: "ARCHIVED" }]) {
        assert.deepEqual(await names({ search: "Courier", ...status }), []);
    }
    const { pagination } = await list({ limit: 2 });
    assert.deepEqual([pagination.total, pagination.totalPages], [3, 2]);
});

test("driver accounts are not in the customer statistics", async () => {
    assert.deepEqual((await list()).statistics, { totalCustomers: 3, activeCustomers: 2, suspendedCustomers: 1 });
});

test("a driver account's details and orders can't be opened directly", async () => {
    for (const { id, name } of drivers) {
        for (const result of [
            await getCustomer(id, { headers: admin.cookie }),
            await customerOrders(id, "", { headers: admin.cookie }),
        ]) {
            assert.equal(result.status, 404, name);
            assert.deepEqual(result.data, { error: "Customer not found" });
            assertPrivate(result);
        }
    }
    for (const { id } of Object.values(customers)) {
        assert.equal((await getCustomer(id, { headers: admin.cookie })).status, 200);
    }
});

test("a driver account can't be edited, suspended, reactivated, archived or restored as a customer", async () => {
    const profiles = () => prisma.driverProfile.findMany({ orderBy: { userId: "asc" } });
    const startProfiles = await profiles();

    for (const account of drivers) {
        const start = await snapshot(account.id);
        const expected = { version: account.updatedAt.toISOString(), status: "ACTIVE", isSuspended: false };
        const edit = { name: "Changed Name", expected: { name: account.name, phoneNumber: null } };
        const results = [await editCustomer(account.id, { headers: admin.cookie, body: edit })];
        for (const action of actions) {
            results.push(await accountAction(action, account.id, { headers: admin.cookie, body: actionBody(action, expected) }));
        }

        for (const result of results) assert.equal(result.status, 404, account.name);
        assert.deepEqual(await snapshot(account.id), start, account.name);
    }
    assert.deepEqual(await profiles(), startProfiles);
});

test("a normal customer can still be edited", async () => {
    const { id, name } = customers.plain;
    const body = { name: "Renamed Customer", expected: { name, phoneNumber: null } };
    assert.equal((await editCustomer(id, { headers: admin.cookie, body })).status, 200);
});
