import "server-only";

import { Prisma } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import { maxInt } from "../_schemas/admin-orders.schema";
import type { AdminOrderListItem, AdminOrdersPage, AdminOrdersQuery } from "../_types/admin-orders.types";

const sortColumns = {
  createdAt: Prisma.sql`o."createdAt"`,
  number: Prisma.sql`o."number"`,
  total: Prisma.sql`o."total"`,
} satisfies Record<AdminOrdersQuery["sortBy"], Prisma.Sql>;

// The driver shown for an order: the one from its latest attempt, or null if that was cancelled.
// Keep it the same as getDriver below. Prisma filters can't compare attempts with each other
const shownDriverId = Prisma.sql`(
  SELECT CASE WHEN a."status" <> 'CANCELLED' THEN a."driverId" END
  FROM "DeliveryAttempt" a
  WHERE a."orderId" = o."id"
  ORDER BY a."attemptNumber" DESC
  LIMIT 1
)`;

const timezone = Prisma.sql`COALESCE(
  (SELECT "timezone" FROM "RestaurantSettings" WHERE "id" = 'restaurant'),
  'Africa/Cairo'
)`;

// Midnight at the restaurant, in UTC like createdAt. Postgres takes care of summer time
const startOfDay = (date: string, daysLater: number) =>
  Prisma.sql`(${date}::date + ${daysLater}::int)::timestamp AT TIME ZONE ${timezone} AT TIME ZONE 'UTC'`;

function searchFilter(search: string) {
  // % and _ mean "anything" in ILIKE, but here they are normal characters
  const pattern = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
  const matches = [
    Prisma.sql`o."customerName" ILIKE ${pattern}`,
    Prisma.sql`o."customerPhone" ILIKE ${pattern}`,
  ];

  // Order numbers never start with 0, so "010" is only part of a phone number
  const number = Number(/^#?([1-9]\d*)$/.exec(search)?.[1]);
  if (number <= maxInt) matches.push(Prisma.sql`o."number" = ${number}::int`);

  return Prisma.sql`(${Prisma.join(matches, " OR ")})`;
}

function buildFilters({ search, status, driverId, date }: AdminOrdersQuery) {
  const filters = [Prisma.sql`TRUE`];

  if (search) filters.push(searchFilter(search));
  if (status) filters.push(Prisma.sql`o."status" = ${status}::"OrderStatus"`);
  if (driverId === "unassigned") filters.push(Prisma.sql`${shownDriverId} IS NULL`);
  else if (driverId) filters.push(Prisma.sql`${shownDriverId} = ${driverId}`);
  if (date) {
    filters.push(Prisma.sql`o."createdAt" >= ${startOfDay(date, 0)}`);
    filters.push(Prisma.sql`o."createdAt" < ${startOfDay(date, 1)}`);
  }

  return Prisma.join(filters, " AND ");
}

const orderSelect = {
  id: true,
  number: true,
  customerName: true,
  customerPhone: true,
  status: true,
  paymentMethod: true,
  paymentStatus: true,
  total: true,
  createdAt: true,
  deliveryAddress: { select: { formattedAddress: true } },
  attempts: {
    orderBy: { attemptNumber: "desc" },
    take: 1,
    select: {
      status: true,
      driver: { select: { userId: true, number: true, user: { select: { name: true } } } },
    },
  },
} satisfies Prisma.OrderSelect;

type OrderRow = Prisma.OrderGetPayload<{ select: typeof orderSelect }>;

function getDriver([latest]: OrderRow["attempts"]) {
  if (!latest || latest.status === "CANCELLED") return null;

  const { userId, number, user } = latest.driver;
  return { id: userId, number, name: user.name };
}

const toListItem = (order: OrderRow): AdminOrderListItem => ({
  id: order.id,
  number: order.number,
  customerName: order.customerName,
  customerPhone: order.customerPhone,
  total: order.total.toFixed(2),
  paymentMethod: order.paymentMethod,
  paymentStatus: order.paymentStatus,
  deliveryAddress: order.deliveryAddress?.formattedAddress ?? null,
  driver: getDriver(order.attempts),
  status: order.status,
  createdAt: order.createdAt.toISOString(),
});

// Returns every customer's orders, so check requireAdmin before calling it
export async function getAdminOrders(query: AdminOrdersQuery): Promise<AdminOrdersPage> {
  const { page, limit, sort, sortBy } = query;
  const direction = sort === "asc" ? Prisma.sql`ASC` : Prisma.sql`DESC`;

  // One statement for the page and the total, so they always use the same filters and the same data
  const [{ ids, total }] = await prisma.$queryRaw<[{ ids: string[]; total: number }]>`
    WITH matches AS (
      SELECT o."id", o."number", ${sortColumns[sortBy]} AS "sortValue"
      FROM "Order" o
      WHERE ${buildFilters(query)}
    )
    SELECT
      (SELECT COUNT(*)::int FROM matches) AS "total",
      ARRAY(
        SELECT "id" FROM matches
        ORDER BY "sortValue" ${direction}, "number" ${direction}
        LIMIT ${limit}::int OFFSET ${(page - 1) * limit}::int
      ) AS "ids"
  `;

  const orders = await prisma.order.findMany({
    where: { id: { in: ids } },
    // The number keeps the order fixed when two have the same time or total
    orderBy: [{ [sortBy]: sort }, { number: sort }],
    select: orderSelect,
  });

  const totalPages = Math.ceil(total / limit);
  return {
    data: orders.map(toListItem),
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: total > 0 && page > 1,
    },
  };
}
