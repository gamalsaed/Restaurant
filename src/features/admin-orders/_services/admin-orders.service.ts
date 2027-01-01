import "server-only";

import { Prisma } from "@/generated/prisma/client";
import type { DeliveryAttemptStatus } from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import { maxInt } from "../_schemas/admin-orders.schema";
import type { AdminOrderListItem, AdminOrdersPage, AdminOrdersQuery } from "../_types/admin-orders.types";
import { getPagination } from "../_utils/pagination.utils";

const sortColumns = {
  createdAt: Prisma.sql`o."createdAt"`,
  number: Prisma.sql`o."number"`,
  total: Prisma.sql`o."total"`,
} satisfies Record<AdminOrdersQuery["sortBy"], Prisma.Sql>;

// The driver shown for an order: the one from its latest attempt, or null if that was cancelled.
// Keep it the same as getShownAttempt below. Prisma filters can't compare attempts with each other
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

function buildFilters({ buyer, search, status, driverId, date, endDate, createdWithin }: AdminOrdersQuery) {
  const filters = [Prisma.sql`TRUE`];

  if (buyer) filters.push(buyer === "guest" ? Prisma.sql`o."guestId" IS NOT NULL` : Prisma.sql`o."customerId" IS NOT NULL`);
  if (search) filters.push(searchFilter(search));
  if (status) filters.push(Prisma.sql`o."status" = ${status}::"OrderStatus"`);
  if (driverId === "unassigned") filters.push(Prisma.sql`${shownDriverId} IS NULL`);
  else if (driverId) filters.push(Prisma.sql`${shownDriverId} = ${driverId}`);
  if (date) {
    filters.push(Prisma.sql`o."createdAt" >= ${startOfDay(date, 0)}`);
    filters.push(Prisma.sql`o."createdAt" < ${startOfDay(endDate ?? date, 1)}`);
  }

  // createdAt is saved in UTC, so "now" has to be UTC too
  if (createdWithin === "24h") {
    filters.push(Prisma.sql`o."createdAt" >= (NOW() AT TIME ZONE 'UTC') - INTERVAL '24 hours'`);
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
      id: true,
      status: true,
      tripId: true,
      trip: { select: { status: true } },
      driver: { select: { userId: true, number: true, user: { select: { name: true } } } },
    },
  },
} satisfies Prisma.OrderSelect;

type OrderRow = Prisma.OrderGetPayload<{ select: typeof orderSelect }>;

// The order details use it too, so both always show the same driver
export const getShownAttempt = <T extends { status: DeliveryAttemptStatus }>(latest?: T) =>
  latest && latest.status !== "CANCELLED" ? latest : null;

function getDriver([latest]: OrderRow["attempts"]) {
  const attempt = getShownAttempt(latest);
  if (!attempt) return null;

  const { userId, number, user } = attempt.driver;
  return { id: userId, number, name: user.name };
}

// Only the latest attempt can be the active one
function getActiveDelivery([latest]: OrderRow["attempts"]) {
  if (latest?.status !== "ASSIGNED") return null;
  return { attemptId: latest.id, tripId: latest.tripId, tripStatus: latest.trip?.status ?? null };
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
  activeDelivery: getActiveDelivery(order.attempts),
  isAssignmentWithdrawn: order.attempts[0]?.status === "CANCELLED",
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

  return { data: orders.map(toListItem), pagination: getPagination(page, limit, total) };
}
