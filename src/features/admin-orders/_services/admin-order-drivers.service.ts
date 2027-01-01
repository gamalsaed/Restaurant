import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import { ConflictError, ServiceError } from "@/shared/_utils/service-error.utils";
import type {
  AssignDriverInput,
  AssignedDriverResult,
  DriverOptionsPage,
  DriverOptionsQuery,
  ReassignDriverInput,
  ReplaceDriverInput,
  ReplacedDriverResult,
} from "../_types/admin-order-drivers.types";
import { getDriverAvailability } from "../_utils/driver-availability.utils";
import { parseDriverNumber } from "../_utils/driver-number.utils";
import { getPagination } from "../_utils/pagination.utils";
import {
  getOpenFailure,
  moveOrder,
  orderChanged,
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

  const number = parseDriverNumber(search);
  if (number !== null) matches.push({ number });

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

// The only place a delivery attempt is created
async function createAttempt(
  tx: Prisma.TransactionClient,
  data: Omit<Prisma.DeliveryAttemptUncheckedCreateInput, "status">,
) {
  const attempt = await tx.deliveryAttempt.create({
    data: { ...data, status: "ASSIGNED" },
    select: { id: true, attemptNumber: true, status: true, assignedAt: true },
  });
  return { ...attempt, assignedAt: attempt.assignedAt.toISOString() };
}

// Withdrawn attempts count too, their numbers are never used again
async function getNextAttemptNumber(tx: Prisma.TransactionClient, orderId: string) {
  const latest = await tx.deliveryAttempt.findFirst({
    where: { orderId },
    orderBy: { attemptNumber: "desc" },
    select: { attemptNumber: true },
  });
  return (latest?.attemptNumber ?? 0) + 1;
}

async function startDelivery(
  tx: Prisma.TransactionClient,
  action: "ASSIGNED" | "REASSIGNED",
  order: MovedOrder,
  driver: ReturnType<typeof toDriver>,
  adminId: string,
  attemptNumber: number,
): Promise<AssignedDriverResult> {
  const attempt = await createAttempt(tx, {
    orderId: order.id,
    driverId: driver.id,
    assignedById: adminId,
    attemptNumber,
    assignedAt: order.updatedAt,
  });

  // The customer's notification is saved with the event, the driver's is only for these two actions
  const result = await saveEvent(tx, action, order, adminId, null);
  await tx.notification.create({
    data: { recipientId: driver.id, eventId: result.eventId, type: "DRIVER_ASSIGNED" },
  });

  return { ...result, deliveryAttempt: { ...attempt, driver } };
}

export const assignDriver = ({ orderId, adminId, driverId }: AssignDriverInput) =>
  runTransaction(async (tx) => {
    const order = await moveOrder(tx, "ASSIGNED", orderId);
    const driver = await lockFreeDriver(tx, driverId);

    const attemptNumber = await getNextAttemptNumber(tx, orderId);
    return startDelivery(tx, "ASSIGNED", order, driver, adminId, attemptNumber);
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

// Writes to the order without changing its status. That locks its row, the same as moveOrder does,
// and moves updatedAt
async function lockOrderOnTheWay(tx: Prisma.TransactionClient, orderId: string) {
  const status = "OUT_FOR_DELIVERY";

  const current = await tx.order.findUnique({ where: { id: orderId }, select: { status: true } });
  if (!current) throw new ServiceError("not-found", "Order not found");
  if (current.status !== status) {
    throw new ConflictError(
      "INVALID_ORDER_TRANSITION",
      "This action is not allowed for the order's status",
    );
  }

  const [order] = await tx.order.updateManyAndReturn({
    where: { id: orderId, status },
    data: { status },
    select: { id: true, number: true, status: true, customerId: true, updatedAt: true },
  });
  if (!order) throw orderChanged();

  return order;
}

// Takes an order that is on the way from one driver and gives it to another, for a breakdown or
// an accident. The status stays, and the driver who has it now doesn't need to be available
export const replaceDriver = ({
  orderId,
  adminId,
  driverId,
  expectedAttemptId,
  reason,
}: ReplaceDriverInput) =>
  runTransaction(async (tx): Promise<ReplacedDriverResult> => {
    const { customerId, ...order } = await lockOrderOnTheWay(tx, orderId);

    // Read after the lock, so a replacement that just ended is seen
    const [active, ...others] = await tx.deliveryAttempt.findMany({
      where: { orderId, status: "ASSIGNED" },
      select: { id: true, driverId: true },
    });
    if (!active || others.length > 0) throw orderChanged();
    if (active.id !== expectedAttemptId) {
      throw new ConflictError("DELIVERY_ATTEMPT_CHANGED", "The order has a newer delivery attempt");
    }
    if (active.driverId === driverId) {
      throw new ConflictError("DRIVER_ALREADY_ASSIGNED", "This driver already has the order");
    }

    const driver = await lockFreeDriver(tx, driverId);

    // Only the status and the end time, so the history still says who had it and since when
    const { count } = await tx.deliveryAttempt.updateMany({
      where: { id: active.id, status: "ASSIGNED" },
      data: { status: "CANCELLED", completedAt: order.updatedAt },
    });
    if (count === 0) throw orderChanged();

    const attempt = await createAttempt(tx, {
      orderId,
      driverId: driver.id,
      assignedById: adminId,
      attemptNumber: await getNextAttemptNumber(tx, orderId),
      assignedAt: order.updatedAt,
    });

    // The same status on both sides is how this differs from trying again after a failure
    const event = await tx.orderEvent.create({
      data: {
        orderId,
        actorId: adminId,
        action: "REASSIGNED",
        fromStatus: order.status,
        toStatus: order.status,
        reason,
        createdAt: order.updatedAt,
      },
      select: { id: true },
    });
    await tx.notification.createMany({
      data: [
        { recipientId: active.driverId, eventId: event.id, type: "ASSIGNMENT_CANCELLED" },
        { recipientId: driver.id, eventId: event.id, type: "DRIVER_ASSIGNED" },
        ...(customerId ? [{ recipientId: customerId, eventId: event.id, type: "ASSIGNMENT_UPDATED" as const }] : []),
      ],
    });

    return {
      ...order,
      action: "REASSIGNED",
      eventId: event.id,
      updatedAt: order.updatedAt.toISOString(),
      deliveryAttempt: { ...attempt, driver },
      previousDriverId: active.driverId,
    };
  });
