import assert from "node:assert/strict";
import { after, test } from "node:test";
import { load, stop } from "./setup.mjs";

const { findNewNotifications, pickSound } = await load("features/notifications/_utils/notification-sound.utils.ts");

after(() => stop({ $disconnect() {} }));

const item = (id, type = "ORDER_ACCEPTED", isRead = false) => ({ id, type, isRead });
const found = (list, known) => findNewNotifications(list, new Set(known)).map(({ id }) => id);

test("only unread notifications that weren't there before are new", () => {
    assert.deepEqual(found([item("b"), item("a")], ["a", "b"]), []);
    assert.deepEqual(found([item("c"), item("b"), item("a")], ["a", "b"]), ["c"]);
    assert.deepEqual(found([item("a")], []), ["a"]);
    // Already opened somewhere else
    assert.deepEqual(found([item("c", "NEW_ORDER", true), item("b")], ["b"]), []);
});

test("an old notification that moves up the page isn't new", () => {
    assert.deepEqual(found([item("b"), item("old")], ["c", "b"]), []);
});

test("a new order only sounds different for an admin, and wins over the others", () => {
    const list = [item("a"), item("b", "NEW_ORDER")];
    assert.equal(pickSound("admin", list), "newOrder");
    assert.equal(pickSound("admin", [item("a")]), "standard");
    assert.equal(pickSound("customer", list), "standard");
    assert.equal(pickSound("driver", [item("a", "ASSIGNMENT_CANCELLED"), item("b", "DRIVER_ASSIGNED")]), "newOrder");
    assert.equal(pickSound("driver", [item("a", "ASSIGNMENT_CANCELLED")]), "standard");
});
