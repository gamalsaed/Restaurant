"use server";

import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { createAddressSchema, type AddressSchemaType } from "../_schema/address.schema";
import type { CreateAddressResult, DeliveryZoneOption } from "../_types/address.types";
import { findDeliveryZone } from "../_utils/delivery-zone.utils";

export async function getDeliveryZones(): Promise<DeliveryZoneOption[]> {
  const zones = await prisma.deliveryZone.findMany({
    where: { isActive: true },
    select: { id: true, nameAr: true, nameEn: true, deliveryFee: true, boundary: true },
  });
  return zones.map((zone) => ({ ...zone, deliveryFee: zone.deliveryFee.toNumber() }));
}

export async function createAddress(input: AddressSchemaType): Promise<CreateAddressResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { error: "unauthorized" };

  const t = await getTranslations("AddressPage.validation");
  const values = createAddressSchema(t).safeParse(input);
  if (!values.success) return { error: "invalid" };

  // The browser checked the zone too, but only this check counts
  const delivery = findDeliveryZone(values.data, await getDeliveryZones());
  if (delivery.status !== "available") return { error: delivery.status };

  const { buildingNumber, floor, apartment, landmark, deliveryNotes, ...required } = values.data;
  await prisma.address.create({
    data: {
      ...required,
      customerId: session.user.id,
      zoneId: delivery.zone.id,
      buildingNumber: buildingNumber || null,
      floor: floor || null,
      apartment: apartment || null,
      landmark: landmark || null,
      deliveryNotes: deliveryNotes || null,
    },
  });
  return { error: null };
}
