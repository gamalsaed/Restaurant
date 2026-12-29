import "server-only";

import prisma from "@/lib/prisma";

// The timezone has the same fallback as the orders' date filter, so "today" is the same day in both
export async function getRestaurantSettings() {
  const settings = await prisma.restaurantSettings.findUnique({
    where: { id: "restaurant" },
    select: { timezone: true, currency: true },
  });
  return {
    timeZone: settings?.timezone ?? "Africa/Cairo",
    currency: settings?.currency ?? "EGP",
  };
}
