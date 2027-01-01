// The home content migration, against a database from just before it. It needs only the SQL files
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const migrations = path.resolve(import.meta.dirname, "../prisma/migrations");
const target = "20270102000000_home_content";
const read = (name) => fs.readFileSync(path.join(migrations, name, "migration.sql"), "utf8");

test("the table holds one page, and the history can be about it", async () => {
    const db = await PGlite.create();
    for (const name of fs.readdirSync(migrations).sort()) {
        if (name < target && fs.existsSync(path.join(migrations, name, "migration.sql"))) await db.exec(read(name));
    }
    await db.exec(read(target));
    await db.query(`INSERT INTO "AuditEvent" ("actorName", "actorRole", "action", "entity") VALUES ('Sara', 'admin', 'UPDATED', 'HOME')`);

    const insert = (id, content) => db.query(`INSERT INTO "HomeContent" ("id", "content", "updatedAt") VALUES ($1, $2::jsonb, now())`, [id, content]);
    for (const [id, content] of [["other", "{}"], ["home", "[]"], ["home", '"x"']]) {
        await assert.rejects(insert(id, content), { code: "23514" }, `${id} ${content}`);
    }
    await insert("home", "{}");
    await assert.rejects(insert("home", "{}"), { code: "23505" });
    await db.close();
});
