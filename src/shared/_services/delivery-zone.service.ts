import "server-only";

import prisma from "@/lib/prisma";
import type { Coordinates, DeliveryZoneOption, ZoneCheck } from "../_types/delivery-zone.types";
import { findDeliveryZone } from "../_utils/delivery-zone.utils";

export async function getActiveDeliveryZones(): Promise<DeliveryZoneOption[]> {
  const zones = await prisma.deliveryZone.findMany({
    where: { isActive: true },
    select: { id: true, nameAr: true, nameEn: true, deliveryFee: true, boundary: true },
  });
  return zones.map((zone) => ({ ...zone, deliveryFee: zone.deliveryFee.toNumber() }));
}

export async function resolveDeliveryZone(location: Coordinates): Promise<ZoneCheck> {
  return findDeliveryZone(location, await getActiveDeliveryZones());
}
