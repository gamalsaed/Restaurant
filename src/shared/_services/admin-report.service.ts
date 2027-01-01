import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { type DeliveryFailureReason, OrderStatus } from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import type {
  AdminOverview,
  AdminReport,
  DeliveredTotals,
  ReportFailureReason,
  ReportPeriod,
  ReportQuery,
  ReportRange,
  ReportStatus,
} from "../_types/admin-report.types";
import { getDays, getPreviousRange, getReportRanges } from "../_utils/admin-report.utils";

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

type ReportSettings = { timeZone: string; currency: string };

// Midnight at the restaurant, in UTC like the saved dates. Postgres takes care of summer time
export const startOfDay = (date: string, daysLater: number, timeZone: string) =>
  Prisma.sql`((${date}::date + ${daysLater}::int)::timestamp AT TIME ZONE ${timeZone} AT TIME ZONE 'UTC')`;

// From the first moment of the first day until the first moment after the last one
const isWithin = (column: Prisma.Sql, { from, to }: ReportRange, timeZone: string) =>
  Prisma.sql`(${column} >= ${startOfDay(from, 0, timeZone)} AND ${column} < ${startOfDay(to, 1, timeZone)})`;

const money = (amount: Prisma.Sql) => Prisma.sql`COALESCE(${amount}, 0)::numeric(20, 2)::text`;

// What the food was sold for. The coupon comes off the food, never off the delivery
const orderSales = Prisma.sql`(o."subtotal" - o."discount")`;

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

async function readReport(
  { date, period }: ReportQuery,
  { timeZone, currency }: ReportSettings,
  // A NULL limit means no limit
  driversLimit: number | null,
  // More queries of the same moment. Their rows come back in the same order
  moreQueries: Prisma.PrismaPromise<unknown>[] = [],
) {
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
  const [[sales], [records], categories, products, recentOrders, statusRows, failureRows, drivers, ...more] =
    await prisma.$transaction(
      [
        prisma.$queryRaw<[Record<ReportPeriod | `${ReportPeriod}Discounts`, string>]>`
          SELECT
            ${money(Prisma.sql`SUM(${orderSales}) FILTER (WHERE ${delivered(ranges.day)})`)} AS "day",
            ${money(Prisma.sql`SUM(${orderSales}) FILTER (WHERE ${delivered(ranges.week)})`)} AS "week",
            ${money(Prisma.sql`SUM(${orderSales}) FILTER (WHERE ${delivered(ranges.month)})`)} AS "month",
            ${money(Prisma.sql`SUM(o."discount") FILTER (WHERE ${delivered(ranges.day)})`)} AS "dayDiscounts",
            ${money(Prisma.sql`SUM(o."discount") FILTER (WHERE ${delivered(ranges.week)})`)} AS "weekDiscounts",
            ${money(Prisma.sql`SUM(o."discount") FILTER (WHERE ${delivered(ranges.month)})`)} AS "monthDiscounts"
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
          LIMIT ${driversLimit}::int
        `,
        ...moreQueries,
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );

  const report: AdminReport = {
    date,
    period,
    ranges,
    timeZone,
    currency,
    generatedAt: new Date().toISOString(),
    sales: records.hasSales ? { day: sales.day, week: sales.week, month: sales.month } : null,
    discounts: records.hasSales
      ? { day: sales.dayDiscounts, week: sales.weekDiscounts, month: sales.monthDiscounts }
      : null,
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
  return { report, more };
}

// Sales of the whole restaurant, so check requireAdmin before calling it
export async function getAdminReport(
  query: ReportQuery,
  settings: ReportSettings,
  // For the file only, the page and the normal API stay short
  { allDrivers = false } = {},
): Promise<AdminReport> {
  const { report } = await readReport(query, settings, allDrivers ? null : driversCount);
  return report;
}

type TotalsRow = DeliveredTotals & {
  previousSales: string;
  previousOrders: number;
  previousAverage: string | null;
  hasPreviousSales: boolean;
  hasPreviousOrders: boolean;
};

// Private like the report, so check getAdmin or requireAdmin before calling it
export async function getAdminOverview(
  query: ReportQuery,
  settings: ReportSettings,
  now = new Date(),
): Promise<AdminOverview> {
  const { timeZone } = settings;
  const ranges = getReportRanges(query.date);
  const range = ranges[query.period];
  const previous = getPreviousRange(query);
  const chartRange = query.period === "day" ? ranges.week : range;

  const deliveredAt = Prisma.sql`o."deliveredAt"`;
  const createdAt = Prisma.sql`o."createdAt"`;
  const start = startOfDay(range.from, 0, timeZone);
  const end = startOfDay(range.to, 1, timeZone);
  const previousStart = startOfDay(previous.from, 0, timeZone);
  // Half a week is compared with half a week: the same days and the same time on the clock.
  // A shorter month before ends where this one starts
  const localNow = Prisma.sql`(${now.toISOString()}::timestamptz AT TIME ZONE ${timeZone})`;
  const previousEnd = Prisma.sql`((
    CASE WHEN ${localNow} < (${range.to}::date + 1)::timestamp
      THEN LEAST(${previous.from}::date::timestamp + (${localNow} - ${range.from}::date::timestamp), ${range.from}::date::timestamp)
      ELSE ${range.from}::date::timestamp
    END) AT TIME ZONE ${timeZone} AT TIME ZONE 'UTC')`;
  const allStatuses = Prisma.join(
    Object.values(OrderStatus).map((status) => Prisma.sql`${status}::"OrderStatus"`),
  );
  const average = (rows: Prisma.Sql) =>
    Prisma.sql`(AVG(${orderSales}) FILTER (WHERE ${rows}))::numeric(20, 2)::text`;
  const isCurrent = Prisma.sql`${deliveredAt} >= ${start}`;
  const isPrevious = Prisma.sql`${deliveredAt} < ${previousEnd}`;

  const { report, more } = await readReport(query, settings, driversCount, [
    prisma.$queryRaw`
      SELECT
        ${money(Prisma.sql`SUM(${orderSales}) FILTER (WHERE ${isCurrent})`)} AS "sales",
        (COUNT(*) FILTER (WHERE ${isCurrent}))::int AS "orders",
        ${average(isCurrent)} AS "average",
        ${money(Prisma.sql`SUM(${orderSales}) FILTER (WHERE ${isPrevious})`)} AS "previousSales",
        (COUNT(*) FILTER (WHERE ${isPrevious}))::int AS "previousOrders",
        ${average(isPrevious)} AS "previousAverage",
        EXISTS (
          SELECT 1 FROM "Order" old WHERE old."status" = 'DELIVERED' AND old."deliveredAt" <= ${previousStart}
        ) AS "hasPreviousSales",
        EXISTS (SELECT 1 FROM "Order" old WHERE old."createdAt" <= ${previousStart}) AS "hasPreviousOrders"
      FROM "Order" o
      WHERE o."status" = 'DELIVERED' AND ${deliveredAt} >= ${previousStart} AND ${deliveredAt} < ${end}
    `,
    prisma.$queryRaw`
      SELECT
        o."status",
        (COUNT(*) FILTER (WHERE ${createdAt} >= ${start}))::int AS "orders",
        (COUNT(*) FILTER (WHERE ${createdAt} < ${previousEnd}))::int AS "previous"
      FROM "Order" o
      WHERE o."status" IN (${allStatuses}) AND ${createdAt} >= ${previousStart} AND ${createdAt} < ${end}
      GROUP BY o."status"
    `,
    // The day on the restaurant's calendar, not the one in UTC
    prisma.$queryRaw`
      SELECT
        to_char(${deliveredAt} AT TIME ZONE 'UTC' AT TIME ZONE ${timeZone}, 'YYYY-MM-DD') AS "date",
        ${money(Prisma.sql`SUM(${orderSales})`)} AS "sales",
        COUNT(*)::int AS "orders"
      FROM "Order" o
      WHERE o."status" = 'DELIVERED' AND ${isWithin(deliveredAt, chartRange, timeZone)}
      GROUP BY 1
    `,
  ]);
  const [[totals], incoming, days] = more as [
    [TotalsRow],
    { status: OrderStatus; orders: number; previous: number }[],
    AdminOverview["days"],
  ];

  return {
    report,
    delivered: { sales: totals.sales, orders: totals.orders, average: totals.average },
    previousDelivered: totals.hasPreviousSales
      ? { sales: totals.previousSales, orders: totals.previousOrders, average: totals.previousAverage }
      : null,
    incoming: Object.values(OrderStatus).map((status) => ({
      status,
      orders: incoming.find((row) => row.status === status)?.orders ?? 0,
    })),
    previousIncoming: totals.hasPreviousOrders
      ? incoming.reduce((sum, row) => sum + row.previous, 0)
      : null,
    days: getDays(chartRange).map(
      (date) => days.find((day) => day.date === date) ?? { date, sales: "0.00", orders: 0 },
    ),
  };
}
