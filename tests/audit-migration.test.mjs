// The audit_events migration, against a database from just before it. It needs only the SQL files
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const migrations = path.resolve(import.meta.dirname, "../prisma/migrations");
const target = "20270101120000_audit_events";
const read = (name) => fs.readFileSync(path.join(migrations, name, "migration.sql"), "utf8");
const users = async (db) => (await db.query(`SELECT * FROM "user" ORDER BY "id"`)).rows;

test("it only adds, and the history outlives the account", async () => {
    const db = await PGlite.create();
    for (const name of fs.readdirSync(migrations).sort()) {
        if (name < target && fs.existsSync(path.join(migrations, name, "migration.sql"))) await db.exec(read(name));
    }
    await db.query(`INSERT INTO "user" ("id", "name", "email", "role", "updatedAt") VALUES ('a', 'Sara', 'a@example.com', 'admin', now())`);
    const start = await users(db);
    await db.exec(read(target));
    assert.deepEqual(await users(db), start);

    await db.query(`INSERT INTO "AuditEvent" ("actorId", "actorName", "actorRole", "action", "entity") VALUES ('a', 'Sara', 'admin', 'REORDERED', 'CATEGORY')`);
    await assert.rejects(
        db.query(`INSERT INTO "AuditEvent" ("actorName", "actorRole", "action", "entity") VALUES ('Sara', 'admin', 'DELETED', 'CATEGORY')`),
        { code: "22P02" },
    );
    await db.query(`DELETE FROM "user" WHERE "id" = 'a'`);
    const { rows } = await db.query(`SELECT * FROM "AuditEvent"`);
    assert.equal(rows.length, 1);
    assert.deepEqual([rows[0].actorId, rows[0].actorName, rows[0].actorRole, rows[0].changes], [null, "Sara", "admin", []]);

    const { rows: indexes } = await db.query(`SELECT indexname FROM pg_indexes WHERE indexname LIKE '%createdAt_idx'`);
    for (const name of ["AuditEvent_createdAt_idx", "AuditEvent_actorId_createdAt_idx", "OrderEvent_createdAt_idx", "ComboEvent_createdAt_idx"]) {
        assert.ok(indexes.some(({ indexname }) => indexname === name), name);
    }
    await db.close();
});
