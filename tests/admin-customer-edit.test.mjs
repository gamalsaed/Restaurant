import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { addCustomer, assertPrivate, editCustomer, snapshot } from "./admin-customers.helpers.mjs";
import { address, addOrder, place, prisma, signUp } from "./helpers.mjs";
import { stop } from "./setup.mjs";

let admin;
const saved = { name: "Old Name", phoneNumber: "01011111111" };
const add = (data) => addCustomer({ ...saved, ...data });

const edit = (id, body, headers = admin.cookie) => editCustomer(id, { headers, body });
const row = (id) => prisma.user.findUnique({ where: { id } });

// Checks the status, and that nothing about the customer changed
async function refused(id, request, status, code) {
    const start = await snapshot(id);
    const result = await request();
    assert.equal(result.status, status, JSON.stringify(result.data));
    if (code) assert.equal(result.data.code, code);
    assertPrivate(result);
    assert.deepEqual(await snapshot(id), start);
    return result;
}

before(async () => {
    admin = await signUp({ role: "admin" });
});
after(() => stop(prisma));

test("the name, the phone or both are saved, trimmed", async () => {
    const customer = await add();
    let expected = saved;
    for (const [changes, result] of [
        [{ name: "  محمد علي  " }, { name: "محمد علي", phoneNumber: saved.phoneNumber }],
        [{ phoneNumber: " 01222222222 " }, { name: "محمد علي", phoneNumber: "01222222222" }],
        [{ name: "Both Changed", phoneNumber: "01533333333" }, { name: "Both Changed", phoneNumber: "01533333333" }],
    ]) {
        const response = await edit(customer.id, { ...changes, expected });
        assert.equal(response.status, 200, JSON.stringify(response.data));
        assertPrivate(response);
        const stored = await row(customer.id);
        assert.deepEqual(response.data, {
            success: true,
            data: {
                id: customer.id,
                ...result,
                version: stored.updatedAt.toISOString(),
                accountStatus: "ACTIVE",
                suspension: null,
            },
        });
        assert.deepEqual([stored.name, stored.phoneNumber, stored.email, stored.role], [result.name, result.phoneNumber, customer.email, "user"]);
        expected = result;
    }
});

test("a mobile app can edit with a Bearer token", async () => {
    const customer = await add();
    assert.equal((await edit(customer.id, { name: "From Phone", expected: saved }, admin.bearer)).status, 200);
});

test("bad names, phones and request bodies are refused", async () => {
    const customer = await add();
    const bodies = [
        ...["ab", "   ", "", "Two\nLines", "Nul\0Name", null, 5].map((name) => ({ name, expected: saved })),
        ...[
            "0101234567", "010123456789", "01312345678", "+201012345678", "٠١٠١٢٣٤٥٦٧٨", "010 1234 5678",
            // The phone can be changed but never removed
            "", "   ", null,
        ].map((phoneNumber) => ({ phoneNumber, expected: saved })),
        {},
        { expected: saved },
        { name: "No Expected" },
        { name: "Half Expected", expected: { name: saved.name } },
        { name: "Extra Expected", expected: { ...saved, role: "user" } },
        // Only the name and phone can be sent
        ...[
            { email: "new@example.com" },
            { role: "admin" },
            { banned: false },
            { archivedAt: null },
            { number: 1 },
            { id: "another" },
            { emailVerified: true },
        ].map((extra) => ({ name: "Sneaky Change", ...extra, expected: saved })),
        [],
    ];
    for (const body of bodies) await refused(customer.id, () => edit(customer.id, body), 400);
});

test("a body that isn't JSON is refused", async () => {
    const customer = await add();
    const send = (text, type) => () =>
        editCustomer(customer.id, { headers: { ...admin.cookie, ...(type && { "content-type": type }) }, text });
    const body = JSON.stringify({ name: "As Text", expected: saved });
    await refused(customer.id, send("{not json", "application/json"), 400);
    await refused(customer.id, send("", "application/json"), 400);
    await refused(customer.id, send(body, "text/plain"), 415);
    await refused(customer.id, send(body, "application/x-www-form-urlencoded"), 415);
});

test("a cookie from another website, or without an origin, can't edit", async () => {
    const customer = await add();
    const body = { name: "Cross Site", expected: saved };
    const { cookie } = admin.cookie;
    for (const headers of [{ cookie }, { cookie, origin: "https://evil.example" }]) {
        await refused(customer.id, () => edit(customer.id, body, headers), 403);
    }
    // A made-up token doesn't fall back to the cookie
    await refused(customer.id, () => edit(customer.id, body, { ...admin.cookie, authorization: "Bearer made-up" }), 401);
});

test("only plain customers can be edited", async () => {
    const body = { name: "New Name", expected: saved };
    for (const [data, status, code] of [
        [{ role: "admin" }, 404],
        [{ role: "driver" }, 404],
        [{ role: null }, 404],
        [{ archivedAt: new Date() }, 404],
        [{ role: "user,driver" }, 409, "CUSTOMER_NOT_EDITABLE"],
        [{ role: "admin,user" }, 409, "CUSTOMER_NOT_EDITABLE"],
    ]) {
        const account = await add(data);
        await refused(account.id, () => edit(account.id, body), status, code);
    }
    await refused("does-not-exist", () => edit("does-not-exist", body), 404);

    // Not even themselves, when the admin also orders
    await prisma.user.update({ where: { id: admin.id }, data: { role: "user,admin", ...saved } });
    await refused(admin.id, () => edit(admin.id, body), 409, "CUSTOMER_NOT_EDITABLE");
    await prisma.user.update({ where: { id: admin.id }, data: { role: "admin" } });
});

test("a newer change is never replaced by an older form", async () => {
    const customer = await add();
    assert.equal((await edit(customer.id, { name: "First Admin", expected: saved })).status, 200);
    const stale = () => edit(customer.id, { phoneNumber: "01222222222", expected: saved });
    const result = await refused(customer.id, stale, 409, "CUSTOMER_CHANGED");
    assert.equal(result.data.error, "The customer was changed by someone else");

    const oldPhone = { name: "First Admin", phoneNumber: "01099999999" };
    await refused(customer.id, () => edit(customer.id, { name: "Old Phone", expected: oldPhone }), 409, "CUSTOMER_CHANGED");
});

test("a customer without a phone can be edited, and can be given one", async () => {
    const customer = await addCustomer({ name: "No Phone" });
    const expected = { name: "No Phone", phoneNumber: null };
    const renamed = await edit(customer.id, { name: "Still None", expected });
    assert.deepEqual([renamed.status, renamed.data.data.phoneNumber], [200, null]);
    const added = await edit(customer.id, { phoneNumber: "01044444444", expected: { ...expected, name: "Still None" } });
    assert.deepEqual([added.status, added.data.data.phoneNumber], [200, "01044444444"]);
});

test("an old value that breaks today's rules doesn't block the other field", async () => {
    const customer = await addCustomer({ name: "Al", phoneNumber: "123" });
    const result = await edit(customer.id, { phoneNumber: "01055555555", expected: { name: "Al", phoneNumber: "123" } });
    assert.deepEqual([result.status, result.data.data.name], [200, "Al"]);
});

test("a suspended customer can be edited and stays suspended", async () => {
    const customer = await add({ banned: true, banReason: "Abuse" });
    const result = await edit(customer.id, { name: "Still Stopped", expected: saved });
    assert.equal(result.status, 200);
    assert.deepEqual(result.data.data.suspension, { reason: "Abuse", until: null });
    assert.equal(result.data.data.accountStatus, "SUSPENDED");
    const stored = await row(customer.id);
    assert.deepEqual([stored.banned, stored.banReason], [true, "Abuse"]);
});

test("old orders, saved addresses and open sessions stay as they were", async () => {
    const customer = await signUp(saved);
    await prisma.address.create({ data: { ...place, customerId: customer.id } });
    await addOrder(customer.id, { customerName: saved.name, customerPhone: saved.phoneNumber, status: "DELIVERED" });
    const [, ...start] = await snapshot(customer.id);

    assert.equal((await edit(customer.id, { name: "New Name", phoneNumber: "01222222222", expected: saved })).status, 200);
    const [, ...end] = await snapshot(customer.id);
    assert.deepEqual(end, start);
    assert.equal((await address("GET", "", { headers: customer.bearer })).status, 200);
});
