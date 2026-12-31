// The restaurant_settings migration, against a database that already has settings, a zone and an order.
// It needs no app code, only the SQL files
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const migrations = path.resolve(import.meta.dirname, "../prisma/migrations");
const target = "20261231120000_restaurant_settings";
const read = (name) => fs.readFileSync(path.join(migrations, name, "migration.sql"), "utf8");
const added = ["formattedAddress", "latitude", "longitude", "openingTime", "closingTime", "pricePerKm", "minimumDeliveryFee"];

const rows = async (db, table) => (await db.query(`SELECT * FROM "${table}" ORDER BY 1`)).rows;
const tables = ["user", "Order", "DeliveryZone", "RestaurantSettings"];
const everything = (db) => Promise.all(tables.map((table) => rows(db, table)));

// The database as it was just before the migration
async function oldDatabase() {
    const db = await PGlite.create();
    for (const name of fs.readdirSync(migrations).sort()) {
        if (name < target && fs.existsSync(path.join(migrations, name, "migration.sql"))) await db.exec(read(name));
    }
    return db;
}

const addSettings = (db, values) => {
    const row = { nameAr: "البيضا", updatedAt: new Date().toISOString(), ...values };
    const names = Object.keys(row).map((name) => `"${name}"`);
    const places = names.map((_, index) => `$${index + 1}`);
    return db.query(`INSERT INTO "RestaurantSettings" (${names}) VALUES (${places})`, Object.values(row));
};

const update = (db, values) => {
    const changes = Object.keys(values).map((name, index) => `"${name}" = $${index + 1}`);
    return db.query(`UPDATE "RestaurantSettings" SET ${changes}`, Object.values(values));
};

test("saved settings, zones, accounts and orders stay as they were", async () => {
    const db = await oldDatabase();
    await db.exec(`
        INSERT INTO "user" ("id", "name", "email", "updatedAt") VALUES ('u1', 'User', 'user@example.com', now());
        INSERT INTO "Order" ("id", "customerId", "customerName", "customerPhone", "subtotal", "deliveryFee", "total", "submissionKey", "updatedAt")
        VALUES ('o1', 'u1', 'User', '01000000000', 100, 25, 125, 'k1', now());
        INSERT INTO "DeliveryZone" ("id", "nameAr", "deliveryFee", "updatedAt") VALUES ('z1', 'Zone', 25, now());
    `);
    await addSettings(db, { currency: "AED", timezone: "Asia/Dubai", isOpen: false, minimumOrderAmount: 50 });
    const [users, orders, zones, [settings]] = await everything(db);

    await db.exec(read(target));
    const empty = Object.fromEntries(added.map((name) => [name, null]));
    assert.deepEqual(await everything(db), [users, orders, zones, [{ ...settings, ...empty }]]);
    await db.close();
});

test("a saved value that breaks a rule stops it, and nothing changes", async () => {
    const db = await oldDatabase();
    await addSettings(db, { minimumOrderAmount: -1 });
    const start = await rows(db, "RestaurantSettings");

    await assert.rejects(db.exec(read(target)), { code: "23514" });
    assert.deepEqual(await rows(db, "RestaurantSettings"), start);
    await db.close();
});

test("afterwards a new row is open with nothing made up, and bad values are refused", async () => {
    const db = await oldDatabase();
    await db.exec(read(target));

    await assert.rejects(addSettings(db, { id: "second" }), { code: "23514" });
    await addSettings(db);
    const [row] = await rows(db, "RestaurantSettings");
    assert.equal(row.isOpen, true);
    for (const name of added) assert.equal(row[name], null, name);

    // Open past midnight, on the edges of the map, with a free kilometre
    await update(db, { openingTime: "18:00", closingTime: "02:00", latitude: -90, longitude: 180, pricePerKm: 0, minimumDeliveryFee: 30 });
    // The other edges, and free everything
    await update(db, { latitude: 90, longitude: -180, minimumOrderAmount: 0, minimumDeliveryFee: 0 });
    // All of it can be taken away again
    await update(db, Object.fromEntries(added.map((name) => [name, null])));
    await update(db, { openingTime: "18:00", closingTime: "02:00", latitude: 0, longitude: 0 });

    const bad = [
        { openingTime: null }, { closingTime: null },
        { openingTime: "24:00" }, { closingTime: "9:00" }, { closingTime: "23:60" },
        { latitude: null }, { longitude: null },
        { latitude: 90.000001 }, { longitude: -180.000001 },
        { minimumOrderAmount: -0.01 }, { pricePerKm: -0.01 }, { minimumDeliveryFee: -0.01 },
    ];
    for (const values of bad) await assert.rejects(update(db, values), { code: "23514" }, JSON.stringify(values));
    await db.close();
});
