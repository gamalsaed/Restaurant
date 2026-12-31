import "server-only";

import prisma from "@/lib/prisma";

// A wrong name would break every date on the screen
function isTimeZone(timeZone: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone });
    return true;
  } catch {
    return false;
  }
}

export const toTimeZone = (saved: string | undefined) =>
  saved && isTimeZone(saved) ? saved : "Africa/Cairo";

// The timezone has the same fallback as the orders' date filter, so "today" is the same day in both
export async function getRestaurantSettings() {
  const settings = await prisma.restaurantSettings.findUnique({
    where: { id: "restaurant" },
    select: { timezone: true, currency: true },
  });
  return {
    timeZone: toTimeZone(settings?.timezone),
    currency: settings?.currency ?? "EGP",
  };
}
