import "server-only";

import prisma from "@/lib/prisma";
import { findCustomerOrder } from "@/shared/_services/customer-order.service";
import { orderNumberSchema } from "../_schemas/order.schema";

const summary = {
  number: true,
  status: true,
  createdAt: true,
  total: true,
} as const;

// customerId comes from the verified account session on both pages.
export async function getCustomerOrders(customerId: string) {
  const orders = await prisma.order.findMany({
    where: { customerId },
    orderBy: [{ createdAt: "desc" }, { number: "desc" }],
    select: summary,
  });
  return orders.map((order) => ({ ...order, total: order.total.toNumber() }));
}

export async function getCustomerOrderByNumber(customerId: string, rawNumber: string) {
  const number = orderNumberSchema.safeParse(rawNumber);
  if (!number.success) return null;

  const order = await findCustomerOrder(customerId, { number: number.data });
  if (!order) return null;

  return {
    id: order.id,
    number: order.number,
    status: order.status,
    createdAt: order.createdAt,
    paymentMethod: order.paymentMethod,
    address: order.deliveryAddress?.formattedAddress ?? null,
    total: order.total.toNumber(),
    couponCode: order.couponCode,
    discount: order.discount.toNumber(),
    deliveryFee: order.deliveryFee.toNumber(),
    items: order.items.map((item) => ({
      id: item.id,
      productNameAr: item.productNameAr,
      productNameEn: item.productNameEn,
      variantNameAr: item.variantNameAr,
      variantNameEn: item.variantNameEn,
      weightGrams: item.weightGrams,
      quantity: item.quantity,
      lineTotal: item.lineTotal.toNumber(),
      extras: item.extras.map(({ nameAr, nameEn }) => ({ nameAr, nameEn })),
    })),
  };
}
