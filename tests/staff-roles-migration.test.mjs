// The staff_roles migration, against a database from just before it. It needs only the SQL files
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const migrations = path.resolve(import.meta.dirname, "../prisma/migrations");
const target = "20270101000000_staff_roles";
const read = (name) => fs.readFileSync(path.join(migrations, name, "migration.sql"), "utf8");
const addUser = (db, role) =>
    db.query(`INSERT INTO "user" ("id", "name", "email", "role", "updatedAt") VALUES ($1, $1, $1 || '@example.com', $1, now())`, [role]);
const users = async (db) => (await db.query(`SELECT * FROM "user" ORDER BY "id"`)).rows;

const oldRoles = ["admin", "driver", "user"];
const newRoles = ["manager", "cashier", "menu_manager", "accountant"];

test("the staff roles are allowed after it, nothing else is, and no account changes", async () => {
    const db = await PGlite.create();
    for (const name of fs.readdirSync(migrations).sort()) {
        if (name < target && fs.existsSync(path.join(migrations, name, "migration.sql"))) await db.exec(read(name));
    }
    for (const role of oldRoles) await addUser(db, role);
    for (const role of newRoles) await assert.rejects(addUser(db, role), { code: "23514" }, role);
    const start = await users(db);

    await db.exec(read(target));
    assert.deepEqual(await users(db), start);
    for (const role of newRoles) await addUser(db, role);
    assert.equal((await users(db)).length, 7);
    for (const role of ["owner", "Manager", "admin,manager", "menu manager", ""]) {
        await assert.rejects(addUser(db, role), { code: "23514" }, role);
    }
    await db.close();
});
