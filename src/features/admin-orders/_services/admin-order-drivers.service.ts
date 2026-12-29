import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import { ConflictError, ServiceError } from "@/shared/_utils/service-error.utils";
import { maxInt } from "../_schemas/admin-orders.schema";
import type {
  AssignDriverInput,
  AssignedDriverResult,
  DriverOptionsPage,
  DriverOptionsQuery,
  ReassignDriverInput,
} from "../_types/admin-order-drivers.types";
import { getDriverAvailability } from "../_utils/driver-availability.utils";
import { getPagination } from "../_utils/pagination.utils";
import {
  getOpenFailure,
  moveOrder,
  resolveFailure,
  runTransaction,
  saveEvent,
  type MovedOrder,
} from "./admin-order-actions.service";
import { isActiveDriver } from "./delivery-options.service";

const driverSelect = {
  userId: true,
  number: true,
  isAvailable: true,
  user: { select: { name: true, phoneNumber: true } },
  _count: { select: { attempts: { where: { status: "ASSIGNED" } } } },
} satisfies Prisma.DriverProfileSelect;

type DriverRow = Prisma.DriverProfileGetPayload<{ select: typeof driverSelect }>;

const toDriver = ({ userId, number, user }: DriverRow) => ({
  id: userId,
  number,
  name: user.name,
  phone: user.phoneNumber,
});

const getAvailability = ({ isAvailable, _count }: DriverRow) =>
  getDriverAvailability(isAvailable, _count.attempts);

function searchFilter(search: string): Prisma.DriverProfileWhereInput {
  // % and _ mean "anything" in a Postgres search, but here they are normal characters
  const contains = search.replace(/[\\%_]/g, "\\$&");
  const matches: Prisma.DriverProfileWhereInput[] = [
    { user: { name: { contains, mode: "insensitive" } } },
    { user: { phoneNumber: { contains } } },
  ];

  // 5, #5 or DRV-005. Without the prefix, "010" is only part of a phone number
  const [, digits] = /^(?:#?(?=[1-9])|DRV-?)(\d+)$/i.exec(search) ?? [];
  if (digits && Number(digits) <= maxInt) matches.push({ number: Number(digits) });

  return { OR: matches };
}

// Drivers' phone numbers, so check requireAdmin before calling it
export async function getDriverOptions(
  orderId: string,
  { page, limit, search }: DriverOptionsQuery,
): Promise<DriverOptionsPage> {
  const where = {
    user: isActiveDriver(),
    ...(search && searchFilter(search)),
  } satisfies Prisma.DriverProfileWhereInput;

  // The same moment for all three, so the total fits the page
  const [order, drivers, total] = await prisma.$transaction(
    [
      prisma.order.findUnique({ where: { id: orderId }, select: { id: true } }),
      prisma.driverProfile.findMany({
        where,
        orderBy: { number: "asc" },
        skip: (page - 1) * limit,
        take: limit,
        select: driverSelect,
      }),
      prisma.driverProfile.count({ where }),
    ],
    { isolationLevel: "RepeatableRead" },
  );
  if (!order) throw new ServiceError("not-found", "Order not found");

  return {
    data: drivers.map((driver) => {
      const availability = getAvailability(driver);
      return {
        ...toDriver(driver),
        isAvailable: driver.isAvailable,
        activeOrders: driver._count.attempts,
        availability,
        canAssign: availability === "AVAILABLE",
      };
    }),
    pagination: getPagination(page, limit, total),
  };
}

// Call it after moveOrder, never before. With one fixed order of locks, two admins can't block each other
async function lockFreeDriver(tx: Prisma.TransactionClient, driverId: string) {
  // Another assignment of this driver waits here. So does a ban, or the driver's own switch
  const locked = await tx.$queryRaw<unknown[]>`
    SELECT d."userId"
    FROM "DriverProfile" d
    JOIN "user" u ON u."id" = d."userId"
    WHERE d."userId" = ${driverId}
    FOR UPDATE OF d
    FOR SHARE OF u
  `;
  if (locked.length === 0) throw new ServiceError("not-found", "Driver not found");

  // A new query, so it sees what was saved while we waited for the lock
  const driver = await tx.driverProfile.findFirst({
    where: { userId: driverId, user: isActiveDriver() },
    select: driverSelect,
  });
  if (!driver) {
    throw new ConflictError("DRIVER_NOT_ELIGIBLE", "This account can't take deliveries");
  }

  const availability = getAvailability(driver);
  if (availability === "UNAVAILABLE") {
    throw new ConflictError("DRIVER_UNAVAILABLE", "The driver is not available");
  }
  if (availability === "BUSY") {
    throw new ConflictError("DRIVER_BUSY", "The driver already has an order");
  }

  return toDriver(driver);
}

async function startDelivery(
  tx: Prisma.TransactionClient,
  action: "ASSIGNED" | "REASSIGNED",
  order: MovedOrder,
  driver: ReturnType<typeof toDriver>,
  adminId: string,
  attemptNumber: number,
): Promise<AssignedDriverResult> {
  const attempt = await tx.deliveryAttempt.create({
    data: {
      orderId: order.id,
      driverId: driver.id,
      assignedById: adminId,
      attemptNumber,
      status: "ASSIGNED",
      assignedAt: order.updatedAt,
    },
    select: { id: true, attemptNumber: true, status: true, assignedAt: true },
  });

  // The customer's notification is saved with the event, the driver's is only for these two actions
  const result = await saveEvent(tx, action, order, adminId, null);
  await tx.notification.create({
    data: { recipientId: driver.id, eventId: result.eventId, type: "DRIVER_ASSIGNED" },
  });

  return {
    ...result,
    deliveryAttempt: { ...attempt, assignedAt: attempt.assignedAt.toISOString(), driver },
  };
}

export const assignDriver = ({ orderId, adminId, driverId }: AssignDriverInput) =>
  runTransaction(async (tx) => {
    const order = await moveOrder(tx, "ASSIGNED", orderId);
    const driver = await lockFreeDriver(tx, driverId);

    // A withdrawn attempt can be there already
    const latest = await tx.deliveryAttempt.findFirst({
      where: { orderId },
      orderBy: { attemptNumber: "desc" },
      select: { attemptNumber: true },
    });

    return startDelivery(tx, "ASSIGNED", order, driver, adminId, (latest?.attemptNumber ?? 0) + 1);
  });

export const reassignDriver = ({
  orderId,
  adminId,
  driverId,
  expectedAttemptId,
}: ReassignDriverInput) =>
  runTransaction(async (tx) => {
    const order = await moveOrder(tx, "REASSIGNED", orderId);

    const failure = await getOpenFailure(tx, orderId);
    if (failure.id !== expectedAttemptId) {
      throw new ConflictError("DELIVERY_ATTEMPT_CHANGED", "The order has a newer failed delivery");
    }

    const driver = await lockFreeDriver(tx, driverId);
    await resolveFailure(tx, failure.id, {
      resolution: "REASSIGNED",
      resolvedAt: order.updatedAt,
      resolvedById: adminId,
    });

    return startDelivery(tx, "REASSIGNED", order, driver, adminId, failure.attemptNumber + 1);
  });
