import "server-only";

import { toTimeZone } from "@/features/admin-orders/_services/restaurant-settings.service";
import prisma from "@/lib/prisma";
import type { PublicRestaurantSettings } from "../_types/restaurant-settings.types";

// Public, guests see it. Every field is picked by hand, so a new column can't show up here by itself.
// Never cached: the restaurant can close at any moment
export async function getPublicRestaurantSettings(): Promise<PublicRestaurantSettings> {
  const settings = await prisma.restaurantSettings.findUnique({
    where: { id: "restaurant" },
    select: {
      nameAr: true,
      nameEn: true,
      isOpen: true,
      openingTime: true,
      closingTime: true,
      minimumOrderAmount: true,
      currency: true,
      timezone: true,
    },
  });
  if (!settings) return { isConfigured: false, isOpen: false };

  return {
    isConfigured: true,
    nameAr: settings.nameAr,
    nameEn: settings.nameEn,
    isOpen: settings.isOpen,
    openingTime: settings.openingTime,
    closingTime: settings.closingTime,
    minimumOrderAmount: settings.minimumOrderAmount.toFixed(2),
    currency: settings.currency,
    timezone: toTimeZone(settings.timezone),
  };
}
