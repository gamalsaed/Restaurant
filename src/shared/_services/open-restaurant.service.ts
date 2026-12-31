import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import { CheckoutError } from "../_utils/service-error.utils";

// For anything that leads to a new order. Throws when the restaurant takes none
export async function getOpenRestaurant(db: Prisma.TransactionClient = prisma) {
  const settings = await db.restaurantSettings.findUnique({
    where: { id: "restaurant" },
    select: { isOpen: true, minimumOrderAmount: true, notifyNewOrders: true },
  });
  if (!settings) throw new CheckoutError("RESTAURANT_NOT_CONFIGURED");
  if (!settings.isOpen) throw new CheckoutError("RESTAURANT_CLOSED");

  return settings;
}
