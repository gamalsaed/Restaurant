import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import { ServiceError } from "@/shared/_utils/service-error.utils";
import type { AdminOrderDetails } from "../_types/admin-order-details.types";
import { toTripSummary, tripSummarySelect } from "./admin-delivery-trips.service";
import { getShownAttempt } from "./admin-orders.service";

const actorSelect = { id: true, name: true } satisfies Prisma.UserSelect;

// Names and prices come from what the order saved, never from today's menu or profile
const orderSelect = {
  id: true,
  number: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  deliveredAt: true,
  source: true,
  operator: { select: { name: true } },
  guestId: true,
  customerName: true,
  customerPhone: true,
  subtotal: true,
  couponCode: true,
  discount: true,
  deliveryFee: true,
  total: true,
  paymentMethod: true,
  paymentStatus: true,
  deliveryAddress: {
    select: {
      formattedAddress: true,
      latitude: true,
      longitude: true,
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
      categoryNameAr: true,
      variantNameAr: true,
      variantNameEn: true,
      quantity: true,
      weightGrams: true,
      unitPrice: true,
      lineTotal: true,
      customerNotes: true,
      extras: {
        orderBy: { id: "asc" },
        select: { id: true, nameAr: true, nameEn: true, quantityPerItem: true, unitPrice: true },
      },
    },
  },
  attempts: {
    orderBy: { attemptNumber: "asc" },
    select: {
      id: true,
      attemptNumber: true,
      status: true,
      assignedAt: true,
      completedAt: true,
      failureReason: true,
      failureNote: true,
      resolution: true,
      resolutionNote: true,
      resolvedAt: true,
      assignedBy: { select: actorSelect },
      resolvedBy: { select: actorSelect },
      driver: {
        select: { userId: true, number: true, user: { select: { name: true, phoneNumber: true } } },
      },
      tripId: true,
    },
  },
  events: {
    // The id keeps the order fixed when two have the same time
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      action: true,
      fromStatus: true,
      toStatus: true,
      reason: true,
      createdAt: true,
      actor: { select: actorSelect },
    },
  },
} satisfies Prisma.OrderSelect;

type OrderRow = Prisma.OrderGetPayload<{ select: typeof orderSelect }>;

const toDriver = ({ userId, number, user }: OrderRow["attempts"][number]["driver"]) => ({
  id: userId,
  number,
  name: user.name,
  phone: user.phoneNumber,
});

function toOrderDetails({
  guestId,
  customerName,
  customerPhone,
  deliveryAddress,
  items,
  attempts,
  events,
  ...order
}: OrderRow): Omit<AdminOrderDetails, "activeDelivery"> {
  const shownAttempt = getShownAttempt(attempts.at(-1));

  return {
    ...order,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    deliveredAt: order.deliveredAt?.toISOString() ?? null,
    customer: { guest: !!guestId, name: customerName, phone: customerPhone },
    deliveryAddress: deliveryAddress && {
      ...deliveryAddress,
      latitude: deliveryAddress.latitude.toNumber(),
      longitude: deliveryAddress.longitude.toNumber(),
    },
    items: items.map((item) => ({
      ...item,
      unitPrice: item.unitPrice.toFixed(2),
      lineTotal: item.lineTotal.toFixed(2),
      extras: item.extras.map((extra) => ({ ...extra, unitPrice: extra.unitPrice.toFixed(2) })),
    })),
    subtotal: order.subtotal.toFixed(2),
    discount: order.discount.toFixed(2),
    deliveryFee: order.deliveryFee.toFixed(2),
    total: order.total.toFixed(2),
    driver: shownAttempt && {
      ...toDriver(shownAttempt.driver),
      attemptStatus: shownAttempt.status,
    },
    // The trip is only sent for the current one, in activeDelivery
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    deliveryAttempts: attempts.map(({ tripId: _tripId, ...attempt }) => ({
      ...attempt,
      driver: toDriver(attempt.driver),
      assignedAt: attempt.assignedAt.toISOString(),
      completedAt: attempt.completedAt?.toISOString() ?? null,
      resolvedAt: attempt.resolvedAt?.toISOString() ?? null,
    })),
    events: events.map((event) => ({ ...event, createdAt: event.createdAt.toISOString() })),
  };
}

async function getActiveDelivery(
  attempts: OrderRow["attempts"],
): Promise<AdminOrderDetails["activeDelivery"]> {
  const current = attempts.find(({ status }) => status === "ASSIGNED");
  if (!current) return null;

  const trip = current.tripId
    ? await prisma.deliveryTrip.findUnique({
        where: { id: current.tripId },
        select: tripSummarySelect,
      })
    : null;

  return {
    attemptId: current.id,
    driverId: current.driver.userId,
    trip: trip && (await toTripSummary(prisma, trip)),
  };
}

// Returns any customer's order, so check requireAdmin before calling it
export async function getAdminOrderDetails(orderId: string): Promise<AdminOrderDetails> {
  const order = await prisma.order.findUnique({ where: { id: orderId }, select: orderSelect });
  if (!order) throw new ServiceError("not-found", "Order not found");

  return { ...toOrderDetails(order), activeDelivery: await getActiveDelivery(order.attempts) };
}
