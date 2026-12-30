import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { addCustomer, assertPrivate, customerOrders, getCustomer } from "./admin-customers.helpers.mjs";
import { addOrder, place, prisma, signUp } from "./helpers.mjs";
import { stop } from "./setup.mjs";

let admin;
const at = (day) => new Date(`2026-02-${String(day).padStart(2, "0")}T10:00:00.000Z`);
const inAnHour = () => new Date(Date.now() + 3_600_000);

const details = async (id) => {
    const result = await getCustomer(id, { headers: admin.cookie });
    assert.equal(result.status, 200);
    assertPrivate(result);
    assert.deepEqual(Object.keys(result.data), ["success", "data"]);
    return result.data.data;
};
const orders = async (id, query = "") => {
    const result = await customerOrders(id, query, { headers: admin.cookie });
    assert.equal(result.status, 200, query);
    assertPrivate(result);
    return result.data;
};

before(async () => {
    admin = await signUp({ role: "admin" });
});
after(() => stop(prisma));

test("a customer comes with these fields only, and the addresses oldest first", async () => {
    const customer = await addCustomer({ name: "منى السيد", phoneNumber: "01055556666" });
    const extra = { buildingNumber: "12", floor: "3", apartment: "7", landmark: "Next to the bank", deliveryNotes: "Ring twice" };
    const full = await prisma.address.create({ data: { ...place, ...extra, customerId: customer.id, createdAt: at(1) } });
    const short = await prisma.address.create({ data: { ...place, label: "Work", customerId: customer.id, createdAt: at(2) } });
    const other = await addCustomer();
    await prisma.address.create({ data: { ...place, label: "Not theirs", customerId: other.id } });

    const shown = { label: "Home", formattedAddress: place.formattedAddress };
    assert.deepEqual(await details(customer.id), {
        id: customer.id,
        number: customer.number,
        name: "منى السيد",
        email: customer.email,
        phoneNumber: "01055556666",
        version: customer.updatedAt.toISOString(),
        accountStatus: "ACTIVE",
        suspension: null,
        createdAt: customer.createdAt.toISOString(),
        archivedAt: null,
        canManage: true,
        addresses: [
            { id: full.id, ...shown, ...extra },
            {
                id: short.id, ...shown, label: "Work",
                buildingNumber: null, floor: null, apartment: null, landmark: null, deliveryNotes: null,
            },
        ],
    });
});

test("a customer with no phone, addresses or orders is still shown", async () => {
    const customer = await addCustomer();
    const data = await details(customer.id);
    assert.deepEqual([data.phoneNumber, data.addresses], [null, []]);
    assert.deepEqual(await orders(customer.id), {
        success: true,
        data: [],
        pagination: { page: 1, limit: 5, total: 0, totalPages: 0, hasNextPage: false, hasPreviousPage: false },
    });
});

test("a running suspension is shown with its reason and end, an ended one isn't", async () => {
    const until = inAnHour();
    const state = async (data) => {
        const { accountStatus, suspension } = await details((await addCustomer(data)).id);
        return [accountStatus, suspension];
    };
    assert.deepEqual(await state({ banned: true, banReason: "Abuse" }), ["SUSPENDED", { reason: "Abuse", until: null }]);
    assert.deepEqual(await state({ banned: true, banExpires: until }), [
        "SUSPENDED",
        { reason: null, until: until.toISOString() },
    ]);
    assert.deepEqual(await state({ banned: true, banReason: "Old", banExpires: new Date(Date.now() - 1000) }), ["ACTIVE", null]);
});

test("an archived customer can still be opened, with the suspension they had", async () => {
    const archivedAt = at(20);
    const stopped = await addCustomer({ archivedAt, banned: true, banReason: "Abuse" });
    const data = await details(stopped.id);
    assert.deepEqual(
        [data.accountStatus, data.archivedAt, data.suspension, data.canManage],
        ["ARCHIVED", archivedAt.toISOString(), { reason: "Abuse", until: null }, true],
    );
    const plain = await details((await addCustomer({ archivedAt })).id);
    assert.deepEqual([plain.accountStatus, plain.suspension], ["ARCHIVED", null]);
});

test("accounts that also have another role can be read but not managed", async () => {
    for (const role of ["admin,user"]) {
        assert.equal((await details((await addCustomer({ role })).id)).canManage, false, role);
    }
    await prisma.user.update({ where: { id: admin.id }, data: { role: "user,admin" } });
    assert.equal((await details(admin.id)).canManage, false);
    await prisma.user.update({ where: { id: admin.id }, data: { role: "admin" } });
});

test("anyone who isn't a customer, or doesn't exist, gives the same 404", async () => {
    const others = [{ role: "admin" }, { role: "driver" }, { role: "user,driver" }, { role: null }, { role: "superuser" }];
    const ids = [admin.id, "does-not-exist"];
    for (const data of others) ids.push((await addCustomer(data)).id);
    for (const id of ids) {
        for (const result of [
            await getCustomer(id, { headers: admin.cookie }),
            await customerOrders(id, "", { headers: admin.cookie }),
        ]) {
            assert.equal(result.status, 404, id);
            assert.deepEqual(result.data, { error: "Customer not found" });
            assertPrivate(result);
        }
    }
});

test("an id that can't be one gives 400", async () => {
    for (const id of ["a b", "a.b", "../admin", "x".repeat(101), "1' OR '1'='1"]) {
        for (const result of [
            await getCustomer(id, { headers: admin.cookie }),
            await customerOrders(id, "", { headers: admin.cookie }),
        ]) {
            assert.equal(result.status, 400, id);
            assert.deepEqual(result.data, { error: "Invalid data" });
        }
    }
});

test("order history is by the order's owner, whatever the names and phones say", async () => {
    const same = { name: "Same Name", phoneNumber: "01099998888" };
    const [first, second] = [await addCustomer(same), await addCustomer(same)];
    const snapshot = { customerName: same.name, customerPhone: same.phoneNumber };
    const mine = await addOrder(first.id, { ...snapshot, status: "DELIVERED" });
    const theirs = await addOrder(second.id, snapshot);

    assert.deepEqual((await orders(first.id)).data, [
        { id: mine.id, number: mine.number, status: "DELIVERED", createdAt: mine.createdAt.toISOString() },
    ]);
    assert.deepEqual((await orders(second.id)).data.map(({ id }) => id), [theirs.id]);
});

test("orders come five at a time, newest first, in one fixed order", async () => {
    const customer = await addCustomer();
    const made = [];
    // The last two were placed at the same moment, so the higher number goes first
    for (const day of [1, 2, 3, 4, 5, 6, 6]) {
        made.push((await addOrder(customer.id, { status: "DELIVERED", createdAt: at(day) })).id);
    }
    const newestFirst = [...made].reverse();
    const ids = async (query) => (await orders(customer.id, query)).data.map(({ id }) => id);

    const first = await orders(customer.id);
    assert.deepEqual(first.data.map(({ id }) => id), newestFirst.slice(0, 5));
    assert.deepEqual(first.pagination, { page: 1, limit: 5, total: 7, totalPages: 2, hasNextPage: true, hasPreviousPage: false });
    assert.deepEqual(await ids("?page=2"), newestFirst.slice(5));
    assert.deepEqual(await ids("?limit=3&page=3"), newestFirst.slice(6));
    assert.deepEqual(await ids("?page=3"), []);

    for (const query of ["?page=0", "?page=abc", "?limit=0", "?limit=101", "?page=2147483647&limit=100"]) {
        const result = await customerOrders(customer.id, query, { headers: admin.cookie });
        assert.equal(result.status, 400, query);
        assertPrivate(result);
    }
});

test("an archived customer keeps the order history", async () => {
    const customer = await addCustomer({ archivedAt: at(20) });
    const order = await addOrder(customer.id, { status: "CANCELLED" });
    assert.deepEqual((await orders(customer.id)).data.map(({ id }) => id), [order.id]);
});
