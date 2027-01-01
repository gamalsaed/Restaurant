import "server-only";

import { Prisma, type PaymentStatus } from "@/generated/prisma/client";
import type { DriverCurrentTrip } from "../_types/driver-orders.types";
import { ConflictError } from "../_utils/service-error.utils";

// Not finished or cancelled. The database allows one of these for a driver
export const openTrip = {
  status: { in: ["PREPARING", "ON_THE_WAY"] },
} satisfies Prisma.DeliveryTripWhereInput;

// The driver has left with the order. Attempts without a trip count too, they left as soon as they were made
export const isDispatched = {
  OR: [{ tripId: null }, { trip: { status: "ON_THE_WAY" } }],
} satisfies Prisma.DeliveryAttemptWhereInput;

// What the driver still has to take for an order
export const getCashToCollect = (order: { total: Prisma.Decimal; paymentStatus: PaymentStatus }) =>
  order.paymentStatus === "COLLECTED" ? new Prisma.Decimal(0) : order.total;

// The driver's open trip as they may know it. Call requireDriver before it
export async function getDriverTrip(
  tx: Prisma.TransactionClient,
  driverId: string,
): Promise<DriverCurrentTrip | null> {
  const trip = await tx.deliveryTrip.findFirst({
    where: { driverId, ...openTrip },
    select: {
      id: true,
      status: true,
      dispatchedAt: true,
      // A withdrawn order is no longer part of it
      attempts: {
        where: { status: { not: "CANCELLED" } },
        select: { status: true, order: { select: { total: true, paymentStatus: true } } },
      },
    },
  });
  if (!trip) return null;

  const { id, status, dispatchedAt, attempts } = trip;
  if (status !== "PREPARING" && status !== "ON_THE_WAY") return null;

  const remaining = attempts.filter((attempt) => attempt.status === "ASSIGNED");
  // Nothing to show for a trip that is still empty
  if (status === "PREPARING" && remaining.length === 0) return null;

  const cash = remaining.reduce(
    (sum, { order }) => sum.plus(getCashToCollect(order)),
    new Prisma.Decimal(0),
  );

  return {
    id,
    status,
    orderCount: attempts.length,
    remaining: remaining.length,
    delivered: attempts.filter((attempt) => attempt.status === "DELIVERED").length,
    failed: attempts.filter((attempt) => attempt.status === "FAILED").length,
    dispatchedAt: dispatchedAt?.toISOString() ?? null,
    // Before it leaves the driver only needs to know how many orders wait
    remainingCash: status === "ON_THE_WAY" ? cash.toFixed(2) : null,
  };
}

// The trip the driver's next order joins, a new one if they have none.
// Lock the driver's row first, so two orders can't start two trips
export async function joinPreparingTrip(
  tx: Prisma.TransactionClient,
  { driverId, adminId, at }: { driverId: string; adminId: string; at: Date },
) {
  const current = await tx.deliveryTrip.findFirst({
    where: { driverId, ...openTrip },
    select: { id: true },
  });
  if (!current) {
    const trip = await tx.deliveryTrip.create({
      data: { driverId, createdById: adminId, createdAt: at },
      select: { id: true },
    });
    return trip.id;
  }

  // Writing to it locks it. If it left meanwhile, nothing matches and the order isn't added
  const { count } = await tx.deliveryTrip.updateMany({
    where: { id: current.id, driverId, status: "PREPARING" },
    data: { updatedAt: at },
  });
  if (count === 0) throw new ConflictError("DRIVER_BUSY", "The driver has already left");

  return current.id;
}

// Always by id, so two changes to the same orders can't block each other. Lock them before a driver or a trip
export async function lockOrders(tx: Prisma.TransactionClient, orderIds: string[]) {
  await tx.$queryRaw`
    SELECT "id" FROM "Order"
    WHERE "id" IN (${Prisma.join(orderIds)})
    ORDER BY "id"
    FOR NO KEY UPDATE
  `;
}

// Take the order's row and the driver's first, never after this one
export async function lockTrip(tx: Prisma.TransactionClient, tripId: string) {
  await tx.$queryRaw`SELECT "id" FROM "DeliveryTrip" WHERE "id" = ${tripId} FOR NO KEY UPDATE`;
}

// Call it after an order of the trip was delivered or failed, in the same transaction
export async function completeTripIfDone(tx: Prisma.TransactionClient, tripId: string) {
  // Two orders can end together. The second waits here, and then it sees that the first one ended
  await lockTrip(tx, tripId);
  const waiting = await tx.deliveryAttempt.count({ where: { tripId, status: "ASSIGNED" } });
  if (waiting > 0) return;

  // A failed order doesn't keep the trip open, the admin deals with it on its own
  const at = new Date();
  await tx.deliveryTrip.updateMany({
    where: { id: tripId, status: "ON_THE_WAY" },
    data: { status: "COMPLETED", completedAt: at, updatedAt: at },
  });
}
