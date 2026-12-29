import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import type { CustomerOrderDetails } from "../_types/customer-order.types";
import { ServiceError } from "../_utils/service-error.utils";

// Everything here comes from what the order saved, never from today's menu or addresses
const orderSelect = {
  id: true,
  number: true,
  status: true,
  paymentMethod: true,
  paymentStatus: true,
  subtotal: true,
  deliveryFee: true,
  total: true,
  createdAt: true,
  updatedAt: true,
  deliveredAt: true,
  deliveryAddress: {
    select: {
      formattedAddress: true,
      buildingNumber: true,
      floor: true,
      apartment: true,
      landmark: true,
      deliveryNotes: true,
      zoneName: true,
    },
  },
  items: {
    // Items have no date or position, the id only keeps the order fixed
    orderBy: { id: "asc" },
    select: {
      id: true,
      productNameAr: true,
      productNameEn: true,
      variantNameAr: true,
      variantNameEn: true,
      weightGrams: true,
      quantity: true,
      customerNotes: true,
      unitPrice: true,
      lineTotal: true,
      extras: {
        orderBy: { id: "asc" },
        select: { nameAr: true, nameEn: true, quantityPerItem: true, unitPrice: true },
      },
    },
  },
  events: {
    // The id keeps the order fixed when two have the same time
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    // Who did it and why stays private
    select: { action: true, fromStatus: true, toStatus: true, createdAt: true },
  },
  attempts: {
    // The driver who has the order now, not the ones before. Only name and phone are for customers
    where: { status: "ASSIGNED" },
    take: 1,
    select: { driver: { select: { user: { select: { name: true, phoneNumber: true } } } } },
  },
} satisfies Prisma.OrderSelect;

type OrderRow = Prisma.OrderGetPayload<{ select: typeof orderSelect }>;

// customerId must come from the verified session. Someone else's order reads as missing
export function findCustomerOrder(
  customerId: string,
  identifier: { id: string } | { number: number },
) {
  return prisma.order.findUnique({
    where: { ...identifier, customerId },
    select: orderSelect,
  });
}

// Things like assigning a driver don't change the status, so the customer doesn't see them
const toStatusHistory = (events: OrderRow["events"]) =>
  events
    .filter(
      ({ action, fromStatus, toStatus }) =>
        action === "CREATED" || (fromStatus !== null && fromStatus !== toStatus),
    )
    .map(({ toStatus, createdAt }) => ({ status: toStatus, createdAt: createdAt.toISOString() }));

function toOrderDetails({ events, items, attempts, ...order }: OrderRow): CustomerOrderDetails {
  const driver = attempts[0]?.driver.user;

  return {
    ...order,
    subtotal: order.subtotal.toFixed(2),
    deliveryFee: order.deliveryFee.toFixed(2),
    total: order.total.toFixed(2),
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    deliveredAt: order.deliveredAt?.toISOString() ?? null,
    items: items.map((item) => ({
      ...item,
      unitPrice: item.unitPrice.toFixed(2),
      lineTotal: item.lineTotal.toFixed(2),
      extras: item.extras.map((extra) => ({ ...extra, unitPrice: extra.unitPrice.toFixed(2) })),
    })),
    statusHistory: toStatusHistory(events),
    ...(order.status === "OUT_FOR_DELIVERY" &&
      driver && { driver: { name: driver.name, phone: driver.phoneNumber } }),
  };
}

// Check requireCustomer before calling it
export async function getCustomerOrderDetails(
  customerId: string,
  orderId: string,
): Promise<CustomerOrderDetails> {
  const order = await findCustomerOrder(customerId, { id: orderId });
  if (!order) throw new ServiceError("not-found", "Order not found");

  return toOrderDetails(order);
}
