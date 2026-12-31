// The single_role migration, against a database that still has the old loose "role" column.
// It needs no app code, only the SQL files
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const migrations = path.resolve(import.meta.dirname, "../prisma/migrations");
const target = "20261231000000_single_role";
const read = (name) => fs.readFileSync(path.join(migrations, name, "migration.sql"), "utf8");

const addUser = (db, id, role) =>
    db.query(`INSERT INTO "user" ("id", "name", "email", "role", "updatedAt") VALUES ($1, $1, $1 || '@example.com', $2, now())`, [id, role]);
const rows = async (db, table) => (await db.query(`SELECT * FROM "${table}" ORDER BY 1`)).rows;
const tables = ["user", "account", "session", "DriverProfile", "Order"];
const everything = (db) => Promise.all(tables.map((table) => rows(db, table)));
const isLocked = async (db) => {
    const { rows: [column] } = await db.query(`SELECT is_nullable FROM information_schema.columns WHERE table_name = 'user' AND column_name = 'role'`);
    const { rows: constraints } = await db.query(`SELECT 1 FROM pg_constraint WHERE conname = 'user_role_check'`);
    return [column.is_nullable === "NO", constraints.length === 1];
};

// The database as it was just before the migration, with one account of each valid role
async function oldDatabase() {
    const db = await PGlite.create();
    for (const name of fs.readdirSync(migrations).sort()) {
        if (name < target && fs.existsSync(path.join(migrations, name, "migration.sql"))) await db.exec(read(name));
    }
    for (const role of ["admin", "user", "driver"]) await addUser(db, role, role);
    await db.exec(`
        INSERT INTO "account" ("id", "accountId", "providerId", "userId", "updatedAt") VALUES ('a1', 'driver', 'credential', 'driver', now());
        INSERT INTO "session" ("id", "expiresAt", "token", "userId", "updatedAt") VALUES ('s1', now(), 't1', 'driver', now());
        INSERT INTO "DriverProfile" ("userId", "updatedAt") VALUES ('driver', now());
        INSERT INTO "Order" ("id", "customerId", "customerName", "customerPhone", "subtotal", "deliveryFee", "total", "submissionKey", "updatedAt")
        VALUES ('o1', 'user', 'User', '01000000000', 1, 0, 1, 'k1', now());
    `);
    return db;
}

test("valid accounts keep their ids, sign-in data, profiles and orders", async () => {
    const db = await oldDatabase();
    const start = await everything(db);
    assert.deepEqual(await isLocked(db), [false, false]);

    await db.exec(read(target));
    assert.deepEqual(await isLocked(db), [true, true]);
    assert.deepEqual(await everything(db), start);
    await db.close();
});

test("it stops on any account without exactly one valid role, and changes nothing", async () => {
    const db = await oldDatabase();
    const invalid = { none: null, empty: "", two: "user,admin", three: "user,admin,driver", unknown: "superuser", cased: "Admin" };
    for (const [id, role] of Object.entries(invalid)) await addUser(db, id, role);
    const start = await everything(db);

    await assert.rejects(db.exec(read(target)), (error) => {
        assert.match(error.message, /single_role: 6 account\(s\)/);
        for (const id of Object.keys(invalid)) assert.ok(error.message.includes(`${id} (`), id);
        for (const id of ["admin (", "driver (", "user ('user')"]) assert.ok(!error.message.includes(`, ${id}`), id);
        return true;
    });
    assert.deepEqual(await isLocked(db), [false, false]);
    assert.deepEqual(await everything(db), start);

    // Once a person has chosen, the same file applies
    await db.query(`UPDATE "user" SET "role" = 'user' WHERE "id" = ANY($1)`, [Object.keys(invalid)]);
    await db.exec(read(target));
    assert.deepEqual(await isLocked(db), [true, true]);
    assert.equal((await rows(db, "user")).length, 9);
    await db.close();
});

test("afterwards the database itself refuses other values, and a new account is a customer", async () => {
    const db = await oldDatabase();
    await db.exec(read(target));

    for (const role of ["", " ", "user,admin", "superuser", "Admin", "driver "]) {
        await assert.rejects(addUser(db, "bad", role), { code: "23514" }, JSON.stringify(role));
        await assert.rejects(db.query(`UPDATE "user" SET "role" = $1 WHERE "id" = 'user'`, [role]), { code: "23514" });
    }
    await assert.rejects(addUser(db, "bad", null), { code: "23502" });
    await assert.rejects(db.query(`UPDATE "user" SET "role" = NULL WHERE "id" = 'user'`), { code: "23502" });

    await db.query(`INSERT INTO "user" ("id", "name", "email", "updatedAt") VALUES ('new', 'New', 'new@example.com', now())`);
    const { rows: [account] } = await db.query(`SELECT "role" FROM "user" WHERE "id" = 'new'`);
    assert.equal(account.role, "user");
    await db.close();
});
