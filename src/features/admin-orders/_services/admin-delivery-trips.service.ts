import "server-only";

import { Prisma, type DeliveryTripStatus, type OrderStatus } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import { getCashToCollect, lockOrders, lockTrip } from "@/shared/_services/delivery-trip.service";
import { ConflictError, ServiceError } from "@/shared/_utils/service-error.utils";
import type {
  AdminDeliveryTrip,
  DeliveryTripSummary,
  DispatchBlocker,
  DispatchedTrip,
  DispatchTripInput,
  WithdrawAssignmentInput,
  WithdrawnAssignment,
} from "../_types/admin-delivery-trips.types";
import { orderChanged, runTransaction } from "./admin-order-actions.service";
import {
  checkDriver,
  lockDriverRows,
  lockOrderAs,
  requireDriver,
} from "./admin-order-drivers.service";

const tripNotFound = () => new ServiceError("not-found", "Delivery trip not found");
const tripLeft = () => new ConflictError("TRIP_NOT_PREPARING", "The trip is not waiting to leave");
const tripChanged = () => new ConflictError("TRIP_CHANGED", "The orders in the trip have changed");

// Why a trip can't leave now, null when it can. The driver rules are the ones dispatching uses
async function getDispatchBlocker(
  db: Prisma.TransactionClient,
  driverId: string,
  status: DeliveryTripStatus,
  orderStatuses: OrderStatus[],
): Promise<DispatchBlocker | null> {
  if (status !== "PREPARING") return "TRIP_NOT_PREPARING";
  if (orderStatuses.length === 0) return "TRIP_EMPTY";
  const { refusal } = await checkDriver(db, driverId, ["PREPARING"]);
  if (refusal) return refusal;
  return orderStatuses.every((orderStatus) => orderStatus === "IN_PROGRESS")
    ? null
    : "ORDER_STATE_CONFLICT";
}

// What toTripSummary needs, for the order's page and the driver's
export const tripSummarySelect = {
  id: true,
  driverId: true,
  status: true,
  attempts: { where: { status: "ASSIGNED" }, select: { order: { select: { status: true } } } },
} satisfies Prisma.DeliveryTripSelect;

export async function toTripSummary(
  db: Prisma.TransactionClient,
  { id, driverId, status, attempts }: Prisma.DeliveryTripGetPayload<{ select: typeof tripSummarySelect }>,
): Promise<DeliveryTripSummary> {
  const orderStatuses = attempts.map(({ order }) => order.status);
  return {
    id,
    status,
    orderCount: attempts.length,
    dispatchBlocker: await getDispatchBlocker(db, driverId, status, orderStatuses),
  };
}

// What the admin reads before sending the trip out. Check requireAdmin before calling it
export async function getDeliveryTrip(tripId: string): Promise<AdminDeliveryTrip> {
  // One moment for the whole answer, so an order added meanwhile can't be half in it
  return prisma.$transaction(
    async (tx) => {
      const trip = await tx.deliveryTrip.findUnique({
        where: { id: tripId },
        select: {
          id: true,
          status: true,
          driver: { select: { userId: true, number: true, user: { select: { name: true } } } },
          attempts: {
            where: { status: "ASSIGNED" },
            orderBy: { order: { number: "asc" } },
            select: {
              id: true,
              order: {
                select: {
                  id: true,
                  number: true,
                  status: true,
                  total: true,
                  paymentStatus: true,
                  deliveryAddress: {
                    select: { formattedAddress: true, landmark: true, zoneName: true },
                  },
                },
              },
            },
          },
        },
      });
      if (!trip) throw tripNotFound();

      let totalCash = new Prisma.Decimal(0);
      const orders = trip.attempts.map(({ id: attemptId, order }) => {
        const cash = getCashToCollect(order);
        totalCash = totalCash.plus(cash);
        return {
          attemptId,
          id: order.id,
          number: order.number,
          address: order.deliveryAddress,
          total: order.total.toFixed(2),
          cashToCollect: cash.toFixed(2),
        };
      });

      return {
        id: trip.id,
        status: trip.status,
        driver: { id: trip.driver.userId, number: trip.driver.number, name: trip.driver.user.name },
        orderCount: orders.length,
        totalCashToCollect: totalCash.toFixed(2),
        orders,
        dispatchBlocker: await getDispatchBlocker(
          tx,
          trip.driver.userId,
          trip.status,
          trip.attempts.map(({ order }) => order.status),
        ),
      };
    },
    { isolationLevel: "RepeatableRead" },
  );
}

// Every order leaves together, or nothing changes
export const dispatchTrip = ({ tripId, adminId, expectedAttemptIds }: DispatchTripInput) =>
  runTransaction(async (tx): Promise<DispatchedTrip> => {
    // Only to know which rows to lock. Everything is read again after the locks
    const candidate = await tx.deliveryTrip.findUnique({
      where: { id: tripId },
      select: {
        driverId: true,
        status: true,
        attempts: { where: { status: "ASSIGNED" }, select: { orderId: true } },
      },
    });
    if (!candidate) throw tripNotFound();
    // A trip never goes back to waiting
    if (candidate.status !== "PREPARING") throw tripLeft();
    if (candidate.attempts.length === 0) throw tripChanged();

    // Orders first, then the driver, then the trip. The same as everywhere else
    await lockOrders(tx, candidate.attempts.map(({ orderId }) => orderId));
    await lockDriverRows(tx, candidate.driverId);
    await lockTrip(tx, tripId);

    const trip = await tx.deliveryTrip.findUnique({
      where: { id: tripId },
      select: {
        status: true,
        // The database makes sure they have the trip's driver
        attempts: {
          where: { status: "ASSIGNED" },
          select: {
            id: true,
            order: { select: { id: true, number: true, status: true, customerId: true } },
          },
        },
      },
    });
    if (!trip) throw tripNotFound();
    // Before the driver check, so a second tap hears that the trip left and not that the driver is busy
    if (trip.status !== "PREPARING") throw tripLeft();

    const expected = new Set(expectedAttemptIds);
    const isSame =
      trip.attempts.length === expectedAttemptIds.length &&
      trip.attempts.every(({ id }) => expected.has(id));
    if (!isSame) throw tripChanged();

    // Refuses a driver who also has an order outside this trip
    await requireDriver(tx, candidate.driverId, ["PREPARING"]);
    if (trip.attempts.some(({ order }) => order.status !== "IN_PROGRESS")) throw orderChanged();

    const at = new Date();
    const left = await tx.deliveryTrip.updateMany({
      where: { id: tripId, status: "PREPARING" },
      data: { status: "ON_THE_WAY", dispatchedAt: at, dispatchedById: adminId, updatedAt: at },
    });
    if (left.count !== 1) throw tripLeft();

    const orderIds = trip.attempts.map(({ order }) => order.id);
    const moved = await tx.order.updateMany({
      where: { id: { in: orderIds }, status: "IN_PROGRESS" },
      data: { status: "OUT_FOR_DELIVERY", updatedAt: at },
    });
    if (moved.count !== orderIds.length) throw orderChanged();

    const events = await tx.orderEvent.createManyAndReturn({
      data: orderIds.map((orderId) => ({
        orderId,
        actorId: adminId,
        action: "DISPATCHED" as const,
        fromStatus: "IN_PROGRESS" as const,
        toStatus: "OUT_FOR_DELIVERY" as const,
        createdAt: at,
      })),
      select: { id: true, orderId: true },
    });
    const eventIds = new Map(events.map(({ id, orderId }) => [orderId, id]));

    await tx.notification.createMany({
      data: trip.attempts.flatMap(({ order }) => {
        const eventId = eventIds.get(order.id)!;
        return [
          { recipientId: candidate.driverId, eventId, type: "DRIVER_ASSIGNED" as const },
          // A guest order has no account to tell
          ...(order.customerId
            ? [{ recipientId: order.customerId, eventId, type: "ORDER_OUT_FOR_DELIVERY" as const }]
            : []),
        ];
      }),
    });

    return {
      id: tripId,
      status: "ON_THE_WAY",
      driverId: candidate.driverId,
      dispatchedAt: at.toISOString(),
      orders: trip.attempts
        .map(({ id: attemptId, order }) => ({
          id: order.id,
          number: order.number,
          attemptId,
          status: "OUT_FOR_DELIVERY" as const,
          eventId: eventIds.get(order.id)!,
        }))
        .sort((a, b) => a.number - b.number),
    };
  });

// Takes one order out of a trip that hasn't left. The order itself doesn't change, and nobody is
// told: neither the customer nor the driver heard about this trip yet
export const withdrawAssignment = ({
  orderId,
  adminId,
  expectedAttemptId,
  expectedTripId,
  reason,
}: WithdrawAssignmentInput) =>
  runTransaction(async (tx): Promise<WithdrawnAssignment> => {
    // The order first, so Go and another withdrawal of it wait here
    const order = await lockOrderAs(tx, orderId, "IN_PROGRESS");

    // Every writer of an attempt locks its order first, so this can't change anymore
    const attempt = await tx.deliveryAttempt.findFirst({
      where: { id: expectedAttemptId, orderId },
      select: { status: true, tripId: true, driverId: true },
    });
    if (attempt?.status !== "ASSIGNED" || attempt.tripId !== expectedTripId) {
      throw new ConflictError("DELIVERY_ATTEMPT_CHANGED", "This assignment has changed");
    }

    // The driver's switch isn't checked: an order can be taken from a driver who turned it off
    await lockDriverRows(tx, attempt.driverId);
    await lockTrip(tx, expectedTripId);
    const trip = await tx.deliveryTrip.findUnique({
      where: { id: expectedTripId },
      select: { status: true },
    });
    if (trip?.status !== "PREPARING") throw tripLeft();

    const at = new Date();
    // It keeps its trip, driver and number, as history
    const withdrawn = await tx.deliveryAttempt.updateMany({
      where: { id: expectedAttemptId, status: "ASSIGNED" },
      data: { status: "CANCELLED", completedAt: at },
    });
    if (withdrawn.count !== 1) throw orderChanged();

    const event = await tx.orderEvent.create({
      data: {
        orderId,
        actorId: adminId,
        action: "ASSIGNMENT_CANCELLED",
        fromStatus: "IN_PROGRESS",
        toStatus: "IN_PROGRESS",
        reason,
        createdAt: at,
      },
      select: { id: true },
    });

    // The trip is locked, so of two last orders taken out together the second one sees none left
    const remainingOrders = await tx.deliveryAttempt.count({
      where: { tripId: expectedTripId, status: "ASSIGNED" },
    });
    if (remainingOrders === 0) {
      const cancelled = await tx.deliveryTrip.updateMany({
        where: { id: expectedTripId, status: "PREPARING" },
        data: { status: "CANCELLED", cancelledAt: at, updatedAt: at },
      });
      if (cancelled.count !== 1) throw tripLeft();
    }

    return {
      orderId,
      orderNumber: order.number,
      status: "IN_PROGRESS",
      attemptId: expectedAttemptId,
      tripId: expectedTripId,
      driverId: attempt.driverId,
      tripStatus: remainingOrders === 0 ? "CANCELLED" : "PREPARING",
      remainingOrders,
      eventId: event.id,
      updatedAt: order.updatedAt.toISOString(),
    };
  });
