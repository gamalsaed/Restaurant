import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { runTransaction } from "@/features/admin-orders/_services/admin-order-actions.service";
import { activeStaffWith, activeWithRole } from "@/lib/permissions";
import type { DeliveryFailureInput, DeliveryReceipt } from "../_types/driver-orders.types";
import { ConflictError } from "../_utils/service-error.utils";
import { completeTripIfDone, isDispatched } from "./delivery-trip.service";
import { deliveryNotFound } from "./driver-orders.service";

// driverId must come from requireDriverMutation, never from the request

type Outcome = {
  action: "DELIVERED" | "DELIVERY_FAILED";
  notification: "ORDER_DELIVERED" | "DELIVERY_FAILED";
  order: Prisma.OrderUncheckedUpdateManyInput & { status: "DELIVERED" | "FAILED_DELIVERY" };
  attempt: Prisma.DeliveryAttemptUncheckedUpdateManyInput;
};

// Why nothing changed. A driver only learns this about an attempt that is or was their own
async function getRefusal(tx: Prisma.TransactionClient, driverId: string, attemptId: string) {
  const attempt = await tx.deliveryAttempt.findFirst({
    where: { id: attemptId, driverId },
    select: { status: true },
  });
  if (!attempt) return deliveryNotFound();
  if (attempt.status === "DELIVERED" || attempt.status === "FAILED") {
    return new ConflictError("DELIVERY_ALREADY_RECORDED", "This delivery already has a result");
  }
  return new ConflictError("DELIVERY_ATTEMPT_CHANGED", "This delivery is no longer with you");
}

async function saveOutcome(
  tx: Prisma.TransactionClient,
  driverId: string,
  attemptId: string,
  at: Date,
  { action, notification, order: orderData, attempt: attemptData }: Outcome,
) {
  // The order first, like every other writer. That locks its row, so a replacement or a second tap waits
  const [order] = await tx.order.updateManyAndReturn({
    where: {
      status: "OUT_FOR_DELIVERY",
      // An order still waiting in a trip can't be ended
      attempts: { some: { id: attemptId, driverId, status: "ASSIGNED", ...isDispatched } },
    },
    data: { ...orderData, updatedAt: at },
    select: { id: true, number: true, customerId: true, total: true },
  });
  if (!order) throw await getRefusal(tx, driverId, attemptId);

  // After waiting for the lock, Postgres checks the order again but not its attempts.
  // So ask again here: if the driver was replaced meanwhile, everything above is undone
  const [attempt] = await tx.deliveryAttempt.updateManyAndReturn({
    where: {
      id: attemptId,
      orderId: order.id,
      driverId,
      status: "ASSIGNED",
      driver: { user: activeWithRole("driver") },
      ...isDispatched,
    },
    data: { ...attemptData, completedAt: at },
    select: { tripId: true },
  });
  if (!attempt) throw await getRefusal(tx, driverId, attemptId);
  if (attempt.tripId) await completeTripIfDone(tx, attempt.tripId);

  // The driver's note stays on the attempt, where only the restaurant reads it
  const event = await tx.orderEvent.create({
    data: {
      orderId: order.id,
      actorId: driverId,
      action,
      fromStatus: "OUT_FOR_DELIVERY",
      toStatus: orderData.status,
      createdAt: at,
    },
    select: { id: true },
  });

  const settings = await tx.restaurantSettings.findUnique({
    where: { id: "restaurant" },
    select: { notifyDeliveryOutcome: true },
  });
  // On unless the restaurant turned it off, the same as the column's default
  const admins =
    settings?.notifyDeliveryOutcome === false
      ? []
      : await tx.user.findMany({
          // An old account can be an admin and this order's customer. It gets the customer's one
          where: { ...activeStaffWith("orders.view"), id: order.customerId ? { not: order.customerId } : undefined },
          select: { id: true },
        });
  await tx.notification.createMany({
    data: [...(order.customerId ? [order.customerId] : []), ...admins.map(({ id }) => id)].map((recipientId) => ({
      recipientId,
      eventId: event.id,
      type: notification,
    })),
  });

  return order;
}

export function confirmDelivery(driverId: string, attemptId: string): Promise<DeliveryReceipt> {
  return runTransaction(async (tx) => {
    const at = new Date();
    const order = await saveOutcome(tx, driverId, attemptId, at, {
      action: "DELIVERED",
      notification: "ORDER_DELIVERED",
      // Delivered always means paid in full, the request can't get here without saying so
      order: { status: "DELIVERED", deliveredAt: at, paymentStatus: "COLLECTED" },
      attempt: { status: "DELIVERED" },
    });
    return {
      status: "DELIVERED",
      attemptId,
      orderNumber: order.number,
      completedAt: at.toISOString(),
      collected: order.total.toFixed(2),
    };
  });
}

export function reportFailedDelivery(
  driverId: string,
  attemptId: string,
  { reason, note }: DeliveryFailureInput,
): Promise<DeliveryReceipt> {
  const failureNote = note || null;

  return runTransaction(async (tx) => {
    const at = new Date();
    const order = await saveOutcome(tx, driverId, attemptId, at, {
      action: "DELIVERY_FAILED",
      notification: "DELIVERY_FAILED",
      // No deliveredAt and no payment, so it never counts as a sale
      order: { status: "FAILED_DELIVERY" },
      attempt: { status: "FAILED", failureReason: reason, failureNote },
    });
    return {
      status: "FAILED",
      attemptId,
      orderNumber: order.number,
      completedAt: at.toISOString(),
      failureReason: reason,
      failureNote,
    };
  });
}
