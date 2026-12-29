import "server-only";

import { activeWithRole } from "@/lib/permissions";
import prisma from "@/lib/prisma";
import type { AdminOrderDriver } from "../_types/admin-orders.types";

// A driver who still works here
export const isActiveDriver = () => activeWithRole("driver");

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
