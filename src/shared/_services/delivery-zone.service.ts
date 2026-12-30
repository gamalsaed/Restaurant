import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import type { Coordinates, DeliveryZoneOption, ZoneCheck } from "../_types/delivery-zone.types";
import { findDeliveryZone } from "../_utils/delivery-zone.utils";
import { ServiceError } from "../_utils/service-error.utils";

const deliveryProblems = {
  outside: "This location is outside our delivery area",
  ambiguous: "This location is in more than one delivery area",
  unconfigured: "Delivery areas are not set up yet",
};

export async function getActiveDeliveryZones(
  db: Prisma.TransactionClient = prisma,
): Promise<DeliveryZoneOption[]> {
  const zones = await db.deliveryZone.findMany({
    where: { isActive: true },
    select: { id: true, nameAr: true, nameEn: true, deliveryFee: true, boundary: true },
  });
  return zones.map((zone) => ({ ...zone, deliveryFee: zone.deliveryFee.toNumber() }));
}

export async function resolveDeliveryZone(
  location: Coordinates,
  db?: Prisma.TransactionClient,
): Promise<ZoneCheck> {
  return findDeliveryZone(location, await getActiveDeliveryZones(db));
}

// For places we must be able to deliver to
export async function requireDeliveryZone(
  location: Coordinates,
  db?: Prisma.TransactionClient,
): Promise<DeliveryZoneOption> {
  const delivery = await resolveDeliveryZone(location, db);
  if (delivery.status === "available") return delivery.zone;

  throw new ServiceError(delivery.status, deliveryProblems[delivery.status]);
}
