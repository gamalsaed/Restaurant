import "server-only";

import { Prisma } from "@/generated/prisma/client";
import type { DeliveryFailureReason } from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import type {
  AdminReport,
  ReportFailureReason,
  ReportQuery,
  ReportRange,
  ReportStatus,
} from "../_types/admin-report.types";
import { getReportRanges } from "../_utils/admin-report.utils";

const topCount = 3;
const recentCount = 2;
const driversCount = 10;

const statuses: ReportStatus[] = [
  "DELIVERED",
  "OUT_FOR_DELIVERY",
  "IN_PROGRESS",
  "PENDING",
  "FAILED_DELIVERY",
];

// From the first moment of the first day until the first moment after the last one, in UTC like the
// saved dates. Postgres takes care of summer time
function isWithin(column: Prisma.Sql, { from, to }: ReportRange, timeZone: string) {
  const startOfDay = (date: string, daysLater: number) =>
    Prisma.sql`((${date}::date + ${daysLater}::int)::timestamp AT TIME ZONE ${timeZone} AT TIME ZONE 'UTC')`;
  return Prisma.sql`(${column} >= ${startOfDay(from, 0)} AND ${column} < ${startOfDay(to, 1)})`;
}

const money = (amount: Prisma.Sql) => Prisma.sql`COALESCE(${amount}, 0)::numeric(20, 2)::text`;

function getFailures(rows: { reason: DeliveryFailureReason | null; orders: number }[]) {
  const orders = { NO_ANSWER: 0, WRONG_ADDRESS: 0, OTHER: 0, NOT_RECORDED: 0 };
  for (const row of rows) {
    if (!row.reason) orders.NOT_RECORDED += row.orders;
    else if (row.reason === "NO_ANSWER" || row.reason === "WRONG_ADDRESS") orders[row.reason] += row.orders;
    else orders.OTHER += row.orders;
  }
  return (Object.keys(orders) as ReportFailureReason[])
    .map((reason) => ({ reason, orders: orders[reason] }))
    .filter(({ reason, orders }) => reason !== "NOT_RECORDED" || orders > 0);
}

// Sales of the whole restaurant, so check requireAdmin before calling it
export async function getAdminReport(
  { date, period }: ReportQuery,
  { timeZone, currency }: { timeZone: string; currency: string },
  // For the file only, the page and the normal API stay short. A NULL limit means no limit
  { allDrivers = false } = {},
): Promise<AdminReport> {
  const ranges = getReportRanges(date);
  const range = ranges[period];

  const delivered = (days: ReportRange) => isWithin(Prisma.sql`o."deliveredAt"`, days, timeZone);
  const sold = Prisma.sql`o."status" = 'DELIVERED' AND ${delivered(range)}`;
  const created = isWithin(Prisma.sql`o."createdAt"`, range, timeZone);
  // Listed one by one, so Postgres can use the index on status and createdAt
  const reported = Prisma.join(statuses.map((status) => Prisma.sql`${status}::"OrderStatus"`));
  // The week can start before the month or end after it
  const allRanges = {
    from: ranges.week.from < ranges.month.from ? ranges.week.from : ranges.month.from,
    to: ranges.week.to > ranges.month.to ? ranges.week.to : ranges.month.to,
  };

  // One snapshot for everything, so an order that moves meanwhile can't be in one number and not in another
  const [[sales], [records], categories, products, recentOrders, statusRows, failureRows, drivers] =
    await prisma.$transaction(
      [
        prisma.$queryRaw<[{ day: string; week: string; month: string }]>`
          SELECT
            ${money(Prisma.sql`SUM(o."subtotal") FILTER (WHERE ${delivered(ranges.day)})`)} AS "day",
            ${money(Prisma.sql`SUM(o."subtotal") FILTER (WHERE ${delivered(ranges.week)})`)} AS "week",
            ${money(Prisma.sql`SUM(o."subtotal") FILTER (WHERE ${delivered(ranges.month)})`)} AS "month"
          FROM "Order" o
          WHERE o."status" = 'DELIVERED' AND ${delivered(allRanges)}
        `,
        prisma.$queryRaw<[{ hasSales: boolean; hasOutcomes: boolean; undatedOrders: number }]>`
          SELECT
            EXISTS (
              SELECT 1 FROM "Order" WHERE "status" = 'DELIVERED' AND "deliveredAt" IS NOT NULL
            ) AS "hasSales",
            EXISTS (
              SELECT 1 FROM "DeliveryAttempt"
              WHERE "status" IN ('DELIVERED', 'FAILED') AND "completedAt" IS NOT NULL
            ) AS "hasOutcomes",
            (
              SELECT COUNT(*)::int FROM "Order" WHERE "status" = 'DELIVERED' AND "deliveredAt" IS NULL
            ) AS "undatedOrders"
        `,
        prisma.$queryRaw<AdminReport["categories"]>`
          WITH totals AS (
            SELECT i."categoryNameAr" AS "name", SUM(i."lineTotal") AS "total"
            FROM "Order" o
            JOIN "OrderItem" i ON i."orderId" = o."id"
            WHERE ${sold}
            GROUP BY i."categoryNameAr"
          ), ranked AS (
            SELECT *, ROW_NUMBER() OVER (ORDER BY "total" DESC, "name" COLLATE "C") AS "rank" FROM totals
          )
          SELECT
            CASE WHEN "rank" <= ${topCount}::int THEN "name" END AS "name",
            ${money(Prisma.sql`SUM("total")`)} AS "total"
          FROM ranked
          GROUP BY 1
          ORDER BY MIN("rank")
        `,
        // A deleted product has no id left, so its saved name stands for it.
        // A renamed one shows the name from its latest order
        prisma.$queryRaw<AdminReport["products"]>`
          SELECT
            i."productId" AS "id",
            (ARRAY_AGG(i."productNameAr" ORDER BY o."deliveredAt" DESC, o."number" DESC, i."id"))[1] AS "nameAr",
            (ARRAY_AGG(i."productNameEn" ORDER BY o."deliveredAt" DESC, o."number" DESC, i."id"))[1] AS "nameEn",
            COUNT(DISTINCT o."id")::int AS "orders"
          FROM "Order" o
          JOIN "OrderItem" i ON i."orderId" = o."id"
          WHERE ${sold}
          GROUP BY i."productId", CASE WHEN i."productId" IS NULL THEN i."productNameAr" END
          ORDER BY "orders" DESC, MIN(i."productNameAr") COLLATE "C", i."productId"
          LIMIT ${topCount}::int
        `,
        prisma.$queryRaw<{ number: number; total: string; deliveredAt: Date }[]>`
          SELECT o."number", ${money(Prisma.sql`o."total"`)} AS "total", o."deliveredAt"
          FROM "Order" o
          WHERE ${sold}
          ORDER BY o."deliveredAt" DESC, o."number" DESC
          LIMIT ${recentCount}::int
        `,
        prisma.$queryRaw<{ status: ReportStatus; orders: number }[]>`
          SELECT o."status", COUNT(*)::int AS "orders"
          FROM "Order" o
          WHERE o."status" IN (${reported}) AND ${created}
          GROUP BY o."status"
        `,
        // Once per order, however many times it failed
        prisma.$queryRaw<{ reason: DeliveryFailureReason | null; orders: number }[]>`
          SELECT latest."failureReason" AS "reason", COUNT(*)::int AS "orders"
          FROM "Order" o
          LEFT JOIN LATERAL (
            SELECT a."failureReason"
            FROM "DeliveryAttempt" a
            WHERE a."orderId" = o."id" AND a."status" = 'FAILED'
            ORDER BY a."attemptNumber" DESC
            LIMIT 1
          ) latest ON TRUE
          WHERE o."status" = 'FAILED_DELIVERY' AND ${created}
          GROUP BY latest."failureReason"
        `,
        prisma.$queryRaw<
          { id: string; number: number; name: string; completed: number; failed: number; total: number }[]
        >`
          SELECT
            d."userId" AS "id", d."number", u."name",
            COUNT(*) FILTER (WHERE a."status" = 'DELIVERED')::int AS "completed",
            COUNT(*) FILTER (WHERE a."status" = 'FAILED')::int AS "failed",
            COUNT(*) OVER ()::int AS "total"
          FROM "DeliveryAttempt" a
          JOIN "DriverProfile" d ON d."userId" = a."driverId"
          JOIN "user" u ON u."id" = d."userId"
          WHERE a."status" IN ('DELIVERED', 'FAILED')
            AND ${isWithin(Prisma.sql`a."completedAt"`, range, timeZone)}
          GROUP BY d."userId", d."number", u."name"
          ORDER BY "completed" DESC, "failed", d."number"
          LIMIT ${allDrivers ? null : driversCount}::int
        `,
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );

  return {
    date,
    period,
    ranges,
    timeZone,
    currency,
    generatedAt: new Date().toISOString(),
    sales: records.hasSales ? sales : null,
    undatedOrders: records.undatedOrders,
    categories,
    products,
    recentOrders: recentOrders.map(({ deliveredAt, ...order }) => ({
      ...order,
      deliveredAt: deliveredAt.toISOString(),
    })),
    statuses: statuses.map((status) => ({
      status,
      orders: statusRows.find((row) => row.status === status)?.orders ?? 0,
    })),
    failures: records.hasOutcomes ? getFailures(failureRows) : null,
    drivers: records.hasOutcomes
      ? {
          total: drivers[0]?.total ?? 0,
          list: drivers.map(({ id, number, name, completed, failed }) => ({ id, number, name, completed, failed })),
        }
      : null,
  };
}
