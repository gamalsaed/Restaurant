// The coupons migration, against a database from just before it. It needs only the SQL files
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const migrations = path.resolve(import.meta.dirname, "../prisma/migrations");
const target = "20270101180000_coupons";
const read = (name) => fs.readFileSync(path.join(migrations, name, "migration.sql"), "utf8");
const refused = { code: "23514" };

const insert = (db, table, row) => {
    const values = { updatedAt: new Date().toISOString(), ...row };
    const names = Object.keys(values).map((name) => `"${name}"`);
    return db.query(`INSERT INTO "${table}" (${names}) VALUES (${names.map((_, index) => `$${index + 1}`)})`, Object.values(values));
};
const order = (id, data) => ({
    id, customerId: "u1", customerName: "User", customerPhone: "01000000000", subtotal: 100, deliveryFee: 25, total: 125, submissionKey: id, ...data,
});
const coupon = (id, data) => ({ id, code: id.toUpperCase(), type: "PERCENT", value: 10, startsOn: "2027-01-01", endsOn: "2027-01-31", ...data });

test("old orders keep their numbers, and the old code can still save one", async () => {
    const db = await PGlite.create();
    for (const name of fs.readdirSync(migrations).sort()) {
        if (name < target && fs.existsSync(path.join(migrations, name, "migration.sql"))) await db.exec(read(name));
    }
    await insert(db, "user", { id: "u1", name: "User", email: "user@example.com" });
    await insert(db, "Order", order("o1"));
    const [old] = (await db.query(`SELECT * FROM "Order"`)).rows;

    await db.exec(read(target));
    assert.deepEqual((await db.query(`SELECT * FROM "Order"`)).rows, [{ ...old, couponId: null, couponCode: null, discount: "0.00" }]);
    await insert(db, "Order", order("o2"));
    // What it keeps in the history
    await db.query(`INSERT INTO "AuditEvent" ("actorName", "actorRole", "action", "entity") VALUES ('Sara', 'admin', 'CREATED', 'COUPON')`);

    for (const bad of [
        { code: "ab1" }, { code: "AB" }, { code: "A B C" }, { value: 0 }, { value: 101 }, { maxDiscount: 0 },
        { type: "FIXED", maxDiscount: 5 }, { minimumOrder: 0 }, { maxUses: 0 }, { maxUsesPerCustomer: 0 }, { endsOn: "2026-12-31" },
    ]) {
        await assert.rejects(insert(db, "Coupon", coupon("bad1", bad)), refused, JSON.stringify(bad));
    }
    await insert(db, "Coupon", coupon("good", { endsOn: "2027-01-01" }));
    await insert(db, "Coupon", coupon("fixed", { type: "FIXED", value: 150 }));
    await assert.rejects(insert(db, "Coupon", coupon("other", { code: "GOOD" })), { code: "23505" });

    // Either all three or none, and never more than the food
    const used = { couponId: "good", couponCode: "GOOD", discount: 10, total: 115 };
    for (const bad of [{ couponId: null }, { couponCode: null }, { discount: 0 }, { discount: 101 }, { discount: -1 }]) {
        await assert.rejects(insert(db, "Order", order("bad", { ...used, ...bad })), refused, JSON.stringify(bad));
    }
    await assert.rejects(insert(db, "Order", order("bad", { discount: 10 })), refused);
    await insert(db, "Order", order("o3", used));
    await assert.rejects(db.query(`DELETE FROM "Coupon" WHERE "id" = 'good'`));
    await db.close();
});
