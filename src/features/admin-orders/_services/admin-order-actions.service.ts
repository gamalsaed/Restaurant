import "server-only";

import { Prisma, type NotificationType, type OrderStatus } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import { ConflictError, ServiceError } from "@/shared/_utils/service-error.utils";
import type {
  AdminOrderAction,
  AdminOrderActionInput,
  AdminOrderActionResult,
  AdminOrderReasonInput,
  ClosedFailureResult,
} from "../_types/admin-order-actions.types";

type Transition = {
  from: OrderStatus;
  to: OrderStatus;
  // What the customer is told. Never the reason, that is for the restaurant. Null: nothing changed for them
  notification: NotificationType | null;
};

const transitions: Record<AdminOrderAction, Transition> = {
  ACCEPTED: { from: "PENDING", to: "IN_PROGRESS", notification: "ORDER_ACCEPTED" },
  REJECTED: { from: "PENDING", to: "REJECTED", notification: "ORDER_REJECTED" },
  CANCELLED: { from: "IN_PROGRESS", to: "CANCELLED", notification: "ORDER_CANCELLED" },
  // Closing a failure is not a status of its own
  FAILURE_CLOSED: {
    from: "FAILED_DELIVERY",
    to: "FAILED_DELIVERY",
    notification: "DELIVERY_REVIEW_CLOSED",
  },
  // What these two do with the driver is in admin-order-drivers.service.ts.
  // An assigned order waits in the driver's trip until it leaves
  ASSIGNED: { from: "IN_PROGRESS", to: "IN_PROGRESS", notification: null },
  REASSIGNED: {
    from: "FAILED_DELIVERY",
    to: "OUT_FOR_DELIVERY",
    notification: "ORDER_OUT_FOR_DELIVERY",
  },
};

export const orderChanged = () =>
  new ConflictError("ORDER_STATE_CONFLICT", "The order was changed by someone else");

// Changes the order first. That locks its row, so another admin's action on the same order waits
// until this one ends. Anything else that changes an order or its attempts must start here too
export async function moveOrder(
  tx: Prisma.TransactionClient,
  action: AdminOrderAction,
  orderId: string,
) {
  const { from, to } = transitions[action];

  const current = await tx.order.findUnique({ where: { id: orderId }, select: { status: true } });
  if (!current) throw new ServiceError("not-found", "Order not found");
  if (current.status !== from) {
    throw new ConflictError(
      "INVALID_ORDER_TRANSITION",
      "This action is not allowed for the order's status",
    );
  }

  // The status is checked again here, because it could have changed since we read it
  const [order] = await tx.order.updateManyAndReturn({
    where: { id: orderId, status: from },
    data: { status: to },
    select: { id: true, number: true, status: true, customerId: true, updatedAt: true },
  });
  if (!order) throw orderChanged();

  // A driver already has it. An accepted order waiting in a trip can't be cancelled or given again
  const active = await tx.deliveryAttempt.count({ where: { orderId, status: "ASSIGNED" } });
  if (active > 0) {
    throw new ConflictError("ORDER_STATE_CONFLICT", "The order still has an active delivery");
  }

  return order;
}

export type MovedOrder = Awaited<ReturnType<typeof moveOrder>>;

export async function saveEvent(
  tx: Prisma.TransactionClient,
  action: AdminOrderAction,
  { customerId, ...order }: MovedOrder,
  adminId: string,
  reason: string | null,
): Promise<AdminOrderActionResult> {
  const { from, to, notification } = transitions[action];

  const event = await tx.orderEvent.create({
    data: {
      orderId: order.id,
      actorId: adminId,
      action,
      fromStatus: from,
      toStatus: to,
      reason,
      createdAt: order.updatedAt,
    },
    select: { id: true },
  });
  if (customerId && notification) await tx.notification.create({
    data: { recipientId: customerId, eventId: event.id, type: notification },
  });

  return { ...order, action, eventId: event.id, updatedAt: order.updatedAt.toISOString() };
}

// The failure an admin can still close or reassign. Call it after moveOrder, so it can't change anymore
export async function getOpenFailure(tx: Prisma.TransactionClient, orderId: string) {
  // Only the latest attempt counts, an older failure was already dealt with
  const latest = await tx.deliveryAttempt.findFirst({
    where: { orderId },
    orderBy: { attemptNumber: "desc" },
    select: { id: true, attemptNumber: true, status: true, resolution: true },
  });
  if (latest?.status !== "FAILED") {
    throw new ConflictError("DELIVERY_FAILURE_NOT_FOUND", "The order has no failed delivery");
  }
  if (latest.resolution) {
    throw new ConflictError(
      "DELIVERY_FAILURE_ALREADY_RESOLVED",
      "The failed delivery was already resolved",
    );
  }

  return latest;
}

export async function resolveFailure(
  tx: Prisma.TransactionClient,
  attemptId: string,
  data: Prisma.DeliveryAttemptUncheckedUpdateManyInput,
) {
  const { count } = await tx.deliveryAttempt.updateMany({
    where: { id: attemptId, status: "FAILED", resolution: null },
    data,
  });
  if (count === 0) throw orderChanged();
}

// The database stopped this one because of another change, and nothing was saved
function isWriteConflict(error: unknown) {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (error.code === "P2034") return true;
  // Raw queries report the same thing in another way
  const cause = error.meta?.driverAdapterError;
  return error.code === "P2010" && cause instanceof Error && cause.message === "TransactionWriteConflict";
}

export async function runTransaction<T>(run: (tx: Prisma.TransactionClient) => Promise<T>) {
  try {
    // After waiting for a lock we have to see what the other admin saved. Stricter levels don't show it
    return await prisma.$transaction(run, { isolationLevel: "ReadCommitted" });
  } catch (error) {
    throw isWriteConflict(error) ? orderChanged() : error;
  }
}

export const acceptOrder = ({ orderId, adminId }: AdminOrderActionInput) =>
  runTransaction(async (tx) =>
    saveEvent(tx, "ACCEPTED", await moveOrder(tx, "ACCEPTED", orderId), adminId, null),
  );

export const rejectOrder = ({ orderId, adminId, reason }: AdminOrderReasonInput) =>
  runTransaction(async (tx) =>
    saveEvent(tx, "REJECTED", await moveOrder(tx, "REJECTED", orderId), adminId, reason),
  );

export const cancelOrder = ({ orderId, adminId, reason }: AdminOrderReasonInput) =>
  runTransaction(async (tx) =>
    saveEvent(tx, "CANCELLED", await moveOrder(tx, "CANCELLED", orderId), adminId, reason),
  );

export const closeDeliveryFailure = ({ orderId, adminId, reason }: AdminOrderReasonInput) =>
  runTransaction(async (tx): Promise<ClosedFailureResult> => {
    const order = await moveOrder(tx, "FAILURE_CLOSED", orderId);
    const latest = await getOpenFailure(tx, orderId);
    await resolveFailure(tx, latest.id, {
      resolution: "CLOSED",
      resolutionNote: reason,
      resolvedAt: order.updatedAt,
      resolvedById: adminId,
    });

    const result = await saveEvent(tx, "FAILURE_CLOSED", order, adminId, reason);
    return {
      ...result,
      deliveryAttempt: {
        id: latest.id,
        attemptNumber: latest.attemptNumber,
        resolution: "CLOSED",
        resolutionNote: reason,
        resolvedAt: result.updatedAt,
      },
    };
  });
