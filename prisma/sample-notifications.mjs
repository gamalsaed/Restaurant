// Sample orders and notifications for one test account.
// Add or reset: node prisma/sample-notifications.mjs you@example.com
// Remove:       node prisma/sample-notifications.mjs --remove
import "dotenv/config";
import pg from "pg";

// Only these three orders have a details page for now
const orders = [
  {
    number: 1048,
    status: "OUT_FOR_DELIVERY",
    // type, order action, order status, minutes ago, already read
    updates: [
      ["ORDER_OUT_FOR_DELIVERY", "ASSIGNED", "OUT_FOR_DELIVERY", 5, false],
      ["ORDER_ACCEPTED", "ACCEPTED", "IN_PROGRESS", 25, false],
      ["NEW_ORDER", "CREATED", "PENDING", 30, true],
    ],
  },
  {
    number: 1042,
    status: "DELIVERED",
    updates: [
      ["ORDER_DELIVERED", "DELIVERED", "DELIVERED", 2800, false],
      ["ORDER_OUT_FOR_DELIVERY", "REASSIGNED", "OUT_FOR_DELIVERY", 2830, true],
      ["DELIVERY_FAILED", "DELIVERY_FAILED", "FAILED_DELIVERY", 2860, true],
      ["ORDER_OUT_FOR_DELIVERY", "ASSIGNED", "OUT_FOR_DELIVERY", 2900, true],
      ["ORDER_ACCEPTED", "ACCEPTED", "IN_PROGRESS", 2930, true],
      ["NEW_ORDER", "CREATED", "PENDING", 2940, true],
    ],
  },
  {
    number: 1029,
    status: "CANCELLED",
    updates: [
      ["ORDER_CANCELLED", "CANCELLED", "CANCELLED", 8600, true],
      ["NEW_ORDER", "CREATED", "PENDING", 8640, true],
    ],
  },
];

const [target] = process.argv.slice(2);
if (!target) throw new Error("Pass the test account's email, or --remove");

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();

try {
  await db.query("BEGIN");

  // The ids are fixed, so this never touches real rows
  const ids = orders.map(({ number }) => `sample-${number}`);
  await db.query(
    `DELETE FROM "Notification" WHERE "eventId" IN (SELECT id FROM "OrderEvent" WHERE "orderId" = ANY($1))`,
    [ids],
  );
  await db.query(`DELETE FROM "OrderEvent" WHERE "orderId" = ANY($1)`, [ids]);
  await db.query(`DELETE FROM "Order" WHERE id = ANY($1)`, [ids]);

  if (target !== "--remove") {
    const { rows } = await db.query(`SELECT id FROM "user" WHERE email = $1`, [target.toLowerCase()]);
    if (!rows[0]) throw new Error("No account has this email");
    for (const order of orders) await addOrder(rows[0].id, order);
  }

  await db.query("COMMIT");
  console.log(target === "--remove" ? "Sample data removed" : "Sample data added");
} catch (error) {
  await db.query("ROLLBACK");
  throw error;
} finally {
  await db.end();
}

async function addOrder(userId, { number, status, updates }) {
  const orderId = `sample-${number}`;
  await db.query(
    `INSERT INTO "Order" (id, number, "customerId", "customerName", "customerPhone", status,
      subtotal, "deliveryFee", total, "submissionKey", "updatedAt")
     VALUES ($1, $2, $3, 'Sample customer', '01000000000', $4, 100, 25, 125, $1, now())`,
    [orderId, number, userId, status],
  );

  for (const [index, [type, action, toStatus, minutesAgo, isRead]] of updates.entries()) {
    const id = `${orderId}-${index}`;
    const createdAt = new Date(Date.now() - minutesAgo * 60_000).toISOString();
    await db.query(
      `INSERT INTO "OrderEvent" (id, "orderId", action, "toStatus", "createdAt") VALUES ($1, $2, $3, $4, $5)`,
      [id, orderId, action, toStatus, createdAt],
    );
    await db.query(
      `INSERT INTO "Notification" (id, "recipientId", "eventId", type, "createdAt", "readAt")
       VALUES ($1, $2, $1, $3, $4, $5)`,
      [id, userId, type, createdAt, isRead ? createdAt : null],
    );
  }
}
