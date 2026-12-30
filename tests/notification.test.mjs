import assert from "node:assert/strict";
import { after, test } from "node:test";
import { addNotification, addOrder, notificationActions, notifications, prisma, run, signUp } from "./helpers.mjs";
import { stop } from "./setup.mjs";

const list = async ({ bearer }, query = "") => (await notifications("GET", query, { headers: bearer })).data;
const readAt = async (id) => (await prisma.notification.findUnique({ where: { id } })).readAt;
const ids = (page) => page.notifications.map(({ id }) => id);

// Both ways to mark one as read. True means it worked
const markWith = {
    api: async ({ bearer }, id) => (await notifications("PATCH", `?id=${id}`, { headers: bearer })).status === 200,
    web: async ({ cookie }, id) => (await run(cookie, () => notificationActions.markAsRead(id))).error === null,
};

async function customerWithOrder() {
    const user = await signUp();
    return { user, order: await addOrder(user.id) };
}

after(() => stop(prisma));

test("a customer without notifications gets an empty list", async () => {
    const user = await signUp();
    assert.deepEqual(await list(user), { notifications: [], unreadCount: 0, nextCursor: null });
});

for (const type of ["cookie", "bearer"]) {
    test(`a customer reads their own list with a ${type}`, async () => {
        const { user, order } = await customerWithOrder();
        const { id } = await addNotification(user.id, order.id);
        const { status, data } = await notifications("GET", "", { headers: user[type] });
        assert.equal(status, 200);
        assert.deepEqual(data.notifications, [
            { id, type: "ORDER_ACCEPTED", orderNumber: order.number, isRead: false },
        ]);
    });
}

test("only customer types are listed and counted, and the others can't be marked", async () => {
    const { user, order } = await customerWithOrder();
    const shown = [
        "NEW_ORDER",
        "ORDER_ACCEPTED",
        "ORDER_REJECTED",
        "ORDER_CANCELLED",
        "ORDER_OUT_FOR_DELIVERY",
        "ORDER_DELIVERED",
        "DELIVERY_FAILED",
        "ASSIGNMENT_UPDATED",
    ];
    const hidden = ["DELIVERY_REVIEW_CLOSED", "DRIVER_ASSIGNED", "ASSIGNMENT_CANCELLED"];
    for (const type of shown) await addNotification(user.id, order.id, type);
    for (const type of hidden) {
        const { id } = await addNotification(user.id, order.id, type);
        for (const mark of Object.values(markWith)) assert.equal(await mark(user, id), false);
        assert.equal(await readAt(id), null);
    }

    const page = await list(user);
    assert.deepEqual(page.notifications.map(({ type }) => type).sort(), shown.sort());
    assert.equal(page.unreadCount, shown.length);
});

test("restaurant alerts about someone else's order never show up, even for an admin who also orders", async () => {
    const { order } = await customerWithOrder();
    const staff = await signUp({ role: "user,admin" });
    const { id } = await addNotification(staff.id, order.id, "NEW_ORDER");

    assert.deepEqual(await list(staff), { notifications: [], unreadCount: 0, nextCursor: null });
    for (const mark of Object.values(markWith)) assert.equal(await mark(staff, id), false);
    assert.equal(await readAt(id), null);
});

test("another customer's notifications can't be read or marked", async () => {
    const { user: owner, order } = await customerWithOrder();
    const { user: other, order: otherOrder } = await customerWithOrder();
    const { id } = await addNotification(owner.id, order.id);
    const { id: otherId } = await addNotification(other.id, otherOrder.id);

    assert.deepEqual(ids(await list(other)), [otherId]);
    assert.ok(!ids(await list(other, `?cursor=${id}`)).includes(id));

    // The same answer as one that doesn't exist
    const taken = await notifications("PATCH", `?id=${id}`, { headers: other.bearer });
    const missing = await notifications("PATCH", "?id=missing", { headers: other.bearer });
    assert.equal(taken.status, 404);
    assert.deepEqual([missing.status, missing.data], [taken.status, taken.data]);
    assert.equal(await markWith.web(other, id), false);
    assert.equal(await readAt(id), null);
});

for (const [name, mark] of Object.entries(markWith)) {
    test(`marking one as read with the ${name} only changes its readAt, and repeating it is safe`, async () => {
        const { user, order } = await customerWithOrder();
        const first = await addNotification(user.id, order.id);
        const second = await addNotification(user.id, order.id, "ORDER_DELIVERED");

        assert.equal(await mark(user, first.id), true);
        const saved = await prisma.notification.findUnique({ where: { id: first.id } });
        assert.ok(saved.readAt);
        assert.deepEqual({ ...saved, readAt: null }, first);

        assert.equal(await mark(user, first.id), true);
        assert.deepEqual(await readAt(first.id), saved.readAt);

        assert.deepEqual(await prisma.notification.findUnique({ where: { id: second.id } }), second);
        const page = await list(user);
        assert.equal(page.unreadCount, 1);
        assert.deepEqual(page.notifications.filter(({ isRead }) => isRead).map(({ id }) => id), [first.id]);
    });
}

test("a body can't change protected fields", async () => {
    const { user, order } = await customerWithOrder();
    const other = await signUp();
    const before = await addNotification(user.id, order.id);
    const body = { recipientId: other.id, type: "ORDER_DELIVERED", eventId: "x", readAt: null };
    await notifications("PATCH", `?id=${before.id}`, { headers: user.bearer, body });
    const saved = await prisma.notification.findUnique({ where: { id: before.id } });
    assert.deepEqual({ ...saved, readAt: null }, before);
});

test("a long list comes newest first, with no repeats, even when the times are equal", async () => {
    const { user, order } = await customerWithOrder();
    const start = Date.UTC(2026, 0, 1);
    const rows = [];
    // Pairs share the same time
    for (let i = 0; i < 23; i++) {
        const createdAt = new Date(start + Math.floor(i / 2) * 1000);
        rows.push(await addNotification(user.id, order.id, "ORDER_ACCEPTED", { createdAt }));
    }
    const expected = rows
        .sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? 1 : -1))
        .map(({ id }) => id);

    const pages = [await list(user)];
    // A new one while the customer is scrolling must not push others into the next page
    await addNotification(user.id, order.id, "ORDER_DELIVERED");
    while (pages.at(-1).nextCursor) pages.push(await list(user, `?cursor=${pages.at(-1).nextCursor}`));

    assert.deepEqual(pages.map((page) => page.notifications.length), [10, 10, 3]);
    assert.deepEqual(pages.flatMap(ids), expected);
    assert.equal(pages[0].unreadCount, 23);
});

test("bad input is refused", async () => {
    const { bearer, cookie } = await signUp();
    assert.equal((await notifications("PATCH", "", { headers: bearer })).status, 400);
    assert.equal((await notifications("PATCH", "?id=", { headers: bearer })).status, 400);
    assert.equal((await notifications("GET", "?cursor=", { headers: bearer })).status, 400);
    for (const id of ["", null, { not: "" }]) {
        assert.deepEqual(await run(cookie, () => notificationActions.markAsRead(id)), { error: "invalid" });
    }
});
