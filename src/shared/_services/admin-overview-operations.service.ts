import "server-only";

import { isActiveDriver } from "@/features/admin-orders/_services/delivery-options.service";
import type { OrderStatus } from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import type { ReportRange } from "../_types/admin-report.types";
import { startOfDay } from "./admin-report.service";

export async function getHourlyOrders(date: string, timeZone: string) {
  const rows = await prisma.$queryRaw<{ hour: number; count: number }[]>`
    SELECT EXTRACT(HOUR FROM ("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${timeZone}))::int AS hour,
           COUNT(*)::int AS count
    FROM "Order"
    WHERE "createdAt" >= ${startOfDay(date, 0, timeZone)}
      AND "createdAt" < ${startOfDay(date, 1, timeZone)}
    GROUP BY 1
  `;
  const counts = new Map(rows.map(({ hour, count }) => [hour, count]));
  return Array.from({ length: 24 }, (_, hour) => counts.get(hour) ?? 0);
}

// Only for orders.view. Include all statuses, unlike the sales report.
export async function getOverviewOrders(range: ReportRange, timeZone: string) {
  const recent = await prisma.$queryRaw<{
      id: string; number: number; customerName: string; total: string; status: OrderStatus; time: string;
    }[]>`
      SELECT id, number, "customerName", total::text, status::text,
        to_char("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${timeZone}, 'YYYY-MM-DD HH24:MI') AS time
      FROM "Order"
      WHERE "createdAt" >= ${startOfDay(range.from, 0, timeZone)}
        AND "createdAt" < ${startOfDay(range.to, 1, timeZone)}
      ORDER BY "createdAt" DESC, number DESC LIMIT 5
    `;
  return { recent };
}

// Only for drivers.manage. Exclude suspended drivers from the active roster.
export async function getOverviewDrivers() {
  const rows = await prisma.driverProfile.findMany({
    where: { user: isActiveDriver() },
    select: {
      userId: true, isAvailable: true, user: { select: { name: true } },
      attempts: { where: { status: "ASSIGNED" }, take: 1, select: { id: true } },
    },
    orderBy: { number: "asc" },
  });
  return rows.map(({ userId, user, attempts, isAvailable }) => ({
    id: userId, name: user.name,
    state: attempts.length ? "busy" : isAvailable ? "available" : "offline",
  } as const));
}
