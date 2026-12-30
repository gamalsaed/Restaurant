import "server-only";

import prisma from "@/lib/prisma";
import type { ReorderItems } from "../_types/reorder.types";
import { getReorderItems } from "../_utils/reorder.utils";
import { ServiceError } from "../_utils/service-error.utils";
import { getCheckoutProducts } from "./checkout-catalog.service";

// Check requireCustomer before calling it. It only reads, the customer still goes through checkout
export async function getReorder(customerId: string, orderId: string): Promise<ReorderItems> {
  const order = await prisma.order.findUnique({
    where: { id: orderId, customerId, status: "DELIVERED" },
    select: {
      items: {
        orderBy: { id: "asc" },
        select: {
          productId: true,
          variantId: true,
          productNameAr: true,
          productNameEn: true,
          variantNameAr: true,
          variantNameEn: true,
          weightGrams: true,
          quantity: true,
          customerNotes: true,
          // Only compared with today's total
          lineTotal: true,
          product: { select: { slug: true } },
          extras: {
            orderBy: { id: "asc" },
            select: { extraProductId: true, quantityPerItem: true },
          },
        },
      },
    },
  });
  if (!order) throw new ServiceError("not-found", "Order not found");

  const slugs = order.items.flatMap(({ product }) => (product ? [product.slug] : []));
  return getReorderItems(order.items, await getCheckoutProducts(slugs), Date.now());
}
