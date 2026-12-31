// The combo_stops migration, against a database that already has notifications and a combo.
// It needs no app code, only the SQL files
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const migrations = path.resolve(import.meta.dirname, "../prisma/migrations");
const target = "20261231180000_combo_stops";
const read = (name) => fs.readFileSync(path.join(migrations, name, "migration.sql"), "utf8");
const rows = async (db, table) => (await db.query(`SELECT * FROM "${table}" ORDER BY 1`)).rows;
const tables = ["Notification", "OrderEvent", "Order", "Product", "ComboItem"];

test("old notifications, orders and combos stay as they were, and the new rules hold", async () => {
    const db = await PGlite.create();
    for (const name of fs.readdirSync(migrations).sort()) {
        if (name < target && fs.existsSync(path.join(migrations, name, "migration.sql"))) await db.exec(read(name));
    }
    await db.exec(`
        INSERT INTO "user" ("id", "name", "email", "updatedAt") VALUES ('u1', 'User', 'user@example.com', now()), ('a1', 'Admin', 'admin@example.com', now());
        INSERT INTO "Order" ("id", "customerId", "customerName", "customerPhone", "subtotal", "deliveryFee", "total", "submissionKey", "updatedAt")
        VALUES ('o1', 'u1', 'User', '01000000000', 100, 25, 125, 'k1', now());
        INSERT INTO "OrderEvent" ("id", "orderId", "action", "toStatus") VALUES ('e1', 'o1', 'CREATED', 'PENDING'), ('e2', 'o1', 'ACCEPTED', 'IN_PROGRESS');
        INSERT INTO "Notification" ("id", "recipientId", "eventId", "type", "readAt")
        VALUES ('n1', 'a1', 'e1', 'NEW_ORDER', now()), ('n2', 'u1', 'e2', 'ORDER_ACCEPTED', NULL);
        INSERT INTO "Category" ("id", "slug", "nameAr", "updatedAt") VALUES ('c1', 'combos', 'كومبو', now());
        INSERT INTO "Product" ("id", "sku", "slug", "nameAr", "categoryId", "pricingType", "updatedAt")
        VALUES ('p1', 'S1', 'p1', 'رز', 'c1', 'FIXED', now()), ('p2', 'S2', 'p2', 'كومبو', 'c1', 'FIXED', now());
        INSERT INTO "ComboItem" ("id", "comboId", "productId", "quantity") VALUES ('i1', 'p2', 'p1', 2);
    `);
    const before = Object.fromEntries(await Promise.all(tables.map(async (table) => [table, await rows(db, table)])));
    assert.equal(before.Notification.length, 2);

    await db.exec(read(target));

    const added = { Notification: { comboEventId: null }, Product: { comboStop: null } };
    for (const table of tables) assert.deepEqual(await rows(db, table), before[table].map((row) => ({ ...row, ...added[table] })), table);
    assert.deepEqual(await rows(db, "ComboEvent"), []);

    // Both, neither, and the same alert twice for one admin
    await db.exec(`INSERT INTO "ComboEvent" ("comboId", "action") VALUES ('p2', 'STOPPED')`);
    const [{ id: comboEventId }] = await rows(db, "ComboEvent");
    const [{ eventId }] = before.Notification;
    const add = (id, order, combo) =>
        db.query(`INSERT INTO "Notification" ("id", "recipientId", "eventId", "comboEventId", "type") VALUES ($1, 'a1', $2, $3, 'COMBO_STOPPED')`, [id, order, combo]);
    await assert.rejects(add("x1", eventId, comboEventId), /Notification_one_event_check|unique/);
    await assert.rejects(add("x2", null, null), /Notification_one_event_check/);
    await add("x3", null, comboEventId);
    await assert.rejects(add("x4", null, comboEventId), /unique/);
    await db.close();
});
