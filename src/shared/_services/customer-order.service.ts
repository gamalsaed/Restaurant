import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import type {
  CustomerOrderDetails,
  CustomerOrderStateDetails,
} from "../_types/customer-order.types";
import { getOrderState } from "../_utils/order-state.utils";
import { ServiceError } from "../_utils/service-error.utils";

// Everything here comes from what the order saved, never from today's menu or addresses
const orderSelect = {
  id: true,
  number: true,
  status: true,
  paymentMethod: true,
  paymentStatus: true,
  subtotal: true,
  couponCode: true,
  discount: true,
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
    orderBy: { attemptNumber: "asc" },
    // No driver and no notes here, those are private
    select: {
      status: true,
      resolution: true,
      resolvedAt: true,
      completedAt: true,
      failureReason: true,
    },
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

// Read only while it can be shown: the driver who has the order now, never one before
async function findCurrentDriver(customerId: string, orderId: string) {
  const attempt = await prisma.deliveryAttempt.findFirst({
    where: { orderId, status: "ASSIGNED", order: { customerId, status: "OUT_FOR_DELIVERY" } },
    select: { driver: { select: { user: { select: { name: true, phoneNumber: true } } } } },
  });
  return attempt?.driver.user ?? null;
}

async function getStateDetails(
  customerId: string,
  { id: orderId, status }: Pick<OrderRow, "id" | "status">,
  attempts: OrderRow["attempts"],
): Promise<CustomerOrderStateDetails | undefined> {
  const state = getOrderState({ status, deliveryAttempts: attempts });

  switch (state) {
    case "REJECTED":
    case "CANCELLED": {
      // The one reason a customer may read. Other events can hold the restaurant's own notes
      const event = await prisma.orderEvent.findFirst({
        where: { orderId, action: state, order: { customerId } },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { reason: true, createdAt: true },
      });
      return { state, reason: event?.reason ?? null, at: event?.createdAt.toISOString() ?? null };
    }
    case "REASSIGNED": {
      const attempt = attempts.findLast(({ resolution }) => resolution === "REASSIGNED");
      return { state, at: attempt?.resolvedAt?.toISOString() ?? null };
    }
    case "FAILED_DELIVERY":
    case "FAILURE_CLOSED": {
      const failed = attempts.findLast((attempt) => attempt.status === "FAILED");
      const failure = {
        failureReason: failed?.failureReason ?? null,
        at: failed?.completedAt?.toISOString() ?? null,
      };
      if (state === "FAILED_DELIVERY") return { state, ...failure };

      const closedAt = attempts.at(-1)?.resolvedAt?.toISOString() ?? null;
      return { state, ...failure, closedAt };
    }
  }
}

function toOrderDetails({
  events,
  items,
  ...order
}: Omit<OrderRow, "attempts">): CustomerOrderDetails {
  return {
    ...order,
    subtotal: order.subtotal.toFixed(2),
    discount: order.discount.toFixed(2),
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
  };
}

// Check requireCustomer before calling it
export async function getCustomerOrderDetails(
  customerId: string,
  orderId: string,
): Promise<CustomerOrderDetails> {
  const order = await findCustomerOrder(customerId, { id: orderId });
  if (!order) throw new ServiceError("not-found", "Order not found");

  // Attempts only feed the state details, the customer never gets the list
  const { attempts, ...row } = order;
  const [currentDriver, stateDetails] = await Promise.all([
    row.status === "OUT_FOR_DELIVERY" ? findCurrentDriver(customerId, row.id) : null,
    getStateDetails(customerId, row, attempts),
  ]);

  return {
    ...toOrderDetails(row),
    ...(currentDriver && {
      currentDriver,
      driver: { name: currentDriver.name, phone: currentDriver.phoneNumber },
    }),
    ...(stateDetails && { stateDetails }),
  };
}
