import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import type { AdminOrderDriver } from "../_types/admin-orders.types";

// Better Auth saves several roles as "user,driver". A plain "contains" would also match "non_driver"
const isDriver = {
  OR: [
    { role: "driver" },
    { role: { startsWith: "driver," } },
    { role: { endsWith: ",driver" } },
    { role: { contains: ",driver," } },
  ],
} satisfies Prisma.UserWhereInput;

// A driver who still works here. Same rules as isAccountBlocked
export const isActiveDriver = () =>
  ({
    AND: isDriver,
    archivedAt: null,
    OR: [{ banned: null }, { banned: false }, { banExpires: { lt: new Date() } }],
  }) satisfies Prisma.UserWhereInput;

// The drivers an admin can filter orders by. This is not a list of who can take an order now
export async function getDeliveryOptions(): Promise<AdminOrderDriver[]> {
  const drivers = await prisma.driverProfile.findMany({
    where: {
      OR: [
        // Drivers who left or were blocked stay in the list while they have old deliveries
        { attempts: { some: {} } },
        { user: isActiveDriver() },
      ],
    },
    orderBy: { number: "asc" },
    select: { userId: true, number: true, user: { select: { name: true } } },
  });

  return drivers.map(({ userId, number, user }) => ({ id: userId, number, name: user.name }));
}
