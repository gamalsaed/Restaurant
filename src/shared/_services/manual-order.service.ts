import "server-only";
import { activeWithRole } from "@/lib/permissions";
import prisma from "@/lib/prisma";
import type { ManualInput } from "../_schemas/manual-order.schema";
import type { PlaceOrderRequest } from "../_types/place-order.types";
import { findMenuProducts } from "./menu.service";
import { placeOrder, previewManualOrder } from "./place-order.service";

export async function manualMenu() {
  const rows = await findMenuProducts({ category: { isActive: true }, status: "PUBLISHED" });
  return rows.filter(row => row.isAvailable && (row.pricingType === "VARIANT" || row.priceVerified)).map(row => ({
    slug: row.slug, nameAr: row.nameAr, nameEn: row.nameEn, pricingType: row.pricingType,
    variants: row.variants.filter(v => v.isAvailable && v.priceVerified),
    extras: row.extras.filter(e => e.isAvailable && e.price !== null),
  }));
}

export async function manualOrder(operatorId: string, data: ManualInput) {
  if (data.action === "lookup") {
    const select = { id: true, name: true };
    const where = { phoneNumber: data.phoneNumber };
    const guests = await prisma.guest.findMany({ where, select, take: 20, orderBy: { createdAt: "desc" } });
    const customers = await prisma.user.findMany({ where: { ...where, ...activeWithRole("user") }, select, take: 20 });
    return [...guests.map(g => ({ ...g, kind: "guest" })), ...customers.map(c => ({ ...c, kind: "registered" }))];
  }

  const { buyer, submissionKey, source, input, destination, couponCode } = data;
  const reviewed = data.action === "place" ? {
    expectedSubtotal: data.expectedSubtotal, expectedDeliveryFee: data.expectedDeliveryFee,
    expectedLineTotals: data.expectedLineTotals, expectedDiscount: data.expectedDiscount,
  } : {};
  const request: PlaceOrderRequest = {
    ...reviewed, submissionKey: "manual-" + operatorId + "-" + submissionKey, couponCode,
    customerId: buyer.kind === "registered" ? buyer.id : operatorId,
    input: { ...input, addressId: "manual" },
    expectedAddressVersion: submissionKey,
    manual: {
      operatorId, source, phoneNumber: buyer.phoneNumber,
      destination: { ...destination, version: submissionKey },
      guest: buyer.kind === "guest" ? buyer : undefined,
    },
  };
  return data.action === "place" ? placeOrder(request) : previewManualOrder(request);
}
