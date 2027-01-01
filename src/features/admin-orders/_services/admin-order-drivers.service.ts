import "server-only";

import { Prisma, type OrderStatus } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import {
  completeTripIfDone,
  joinPreparingTrip,
  lockOrders,
  lockTrip,
  openTrip,
} from "@/shared/_services/delivery-trip.service";
import { ConflictError, ServiceError } from "@/shared/_utils/service-error.utils";
import type {
  AssignDriverInput,
  AssignedDriverResult,
  DriverAssignmentAvailability,
  DriverOptionsPage,
  DriverOptionsQuery,
  ReassignDriverInput,
  ReplaceDriverInput,
  ReplacedDriverResult,
} from "../_types/admin-order-drivers.types";
import { getAssignmentAvailability } from "../_utils/driver-availability.utils";
import { parseDriverNumber } from "../_utils/driver-number.utils";
import { getPagination } from "../_utils/pagination.utils";
import {
  getOpenFailure,
  moveOrder,
  orderChanged,
  resolveFailure,
  runTransaction,
  saveEvent,
} from "./admin-order-actions.service";
import { isActiveDriver } from "./delivery-options.service";

const driverSelect = {
  userId: true,
  number: true,
  isAvailable: true,
  user: { select: { name: true, phoneNumber: true } },
  _count: { select: { attempts: { where: { status: "ASSIGNED" } } } },
  trips: {
    where: openTrip,
    select: {
      id: true,
      status: true,
      _count: { select: { attempts: { where: { status: "ASSIGNED" } } } },
    },
  },
} satisfies Prisma.DriverProfileSelect;

type DriverRow = Prisma.DriverProfileGetPayload<{ select: typeof driverSelect }>;

const toDriver = ({ userId, number, user }: DriverRow) => ({
  id: userId,
  number,
  name: user.name,
  phone: user.phoneNumber,
});

function getAvailability({ isAvailable, _count, trips }: DriverRow) {
  const trip = trips.at(0);
  return getAssignmentAvailability({
    isAvailable,
    activeOrders: _count.attempts,
    openTrip: trip ? { status: trip.status, activeOrders: trip._count.attempts } : null,
  });
}

// A new order can wait with the driver until they leave. One given again or taken over leaves right away
const canTakeNewOrder: DriverAssignmentAvailability[] = ["AVAILABLE", "PREPARING"];
const canTakeOrderNow: DriverAssignmentAvailability[] = ["AVAILABLE"];
const leavesRightAway: OrderStatus[] = ["FAILED_DELIVERY", "OUT_FOR_DELIVERY"];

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
      prisma.order.findUnique({ where: { id: orderId }, select: { status: true } }),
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

  const allowed = leavesRightAway.includes(order.status) ? canTakeOrderNow : canTakeNewOrder;

  return {
    data: drivers.map((driver) => {
      const availability = getAvailability(driver);
      const trip = driver.trips.at(0);
      return {
        ...toDriver(driver),
        isAvailable: driver.isAvailable,
        activeOrders: driver._count.attempts,
        availability,
        openTrip: trip ? { id: trip.id, status: trip.status } : null,
        canAssign: allowed.includes(availability),
      };
    }),
    pagination: getPagination(page, limit, total),
  };
}

// Lock the order rows first, then the driver. With one fixed order of locks, two admins can't block each other
export async function lockDriverRows(tx: Prisma.TransactionClient, driverId: string) {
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
}

// Why the driver can't take orders in one of these states, or the driver when they can.
// The buttons ask this too, so they agree with what saving will say
export async function checkDriver(
  db: Prisma.TransactionClient,
  driverId: string,
  allowed: DriverAssignmentAvailability[],
) {
  const driver = await db.driverProfile.findFirst({
    where: { userId: driverId, user: isActiveDriver() },
    select: driverSelect,
  });
  if (!driver) return { refusal: "DRIVER_NOT_ELIGIBLE" as const };

  const availability = getAvailability(driver);
  if (availability === "UNAVAILABLE") return { refusal: "DRIVER_UNAVAILABLE" as const };
  if (!allowed.includes(availability)) return { refusal: "DRIVER_BUSY" as const };

  return { refusal: null, driver: toDriver(driver) };
}

const refusalMessages = {
  DRIVER_NOT_ELIGIBLE: "This account can't take deliveries",
  DRIVER_UNAVAILABLE: "The driver is not available",
  DRIVER_BUSY: "The driver already has an order",
};

// Call it after lockDriverRows. A new query, so it sees what was saved while we waited for the lock
export async function requireDriver(
  tx: Prisma.TransactionClient,
  driverId: string,
  allowed: DriverAssignmentAvailability[],
) {
  const result = await checkDriver(tx, driverId, allowed);
  if (result.refusal) throw new ConflictError(result.refusal, refusalMessages[result.refusal]);
  return result.driver;
}

async function lockDriver(
  tx: Prisma.TransactionClient,
  driverId: string,
  allowed: DriverAssignmentAvailability[],
) {
  await lockDriverRows(tx, driverId);
  return requireDriver(tx, driverId, allowed);
}

// The only place delivery attempts are created. One query for all of them, found again by order
async function createAttempts(
  tx: Prisma.TransactionClient,
  data: Omit<Prisma.DeliveryAttemptCreateManyInput, "status">[],
) {
  const attempts = await tx.deliveryAttempt.createManyAndReturn({
    data: data.map((attempt) => ({ ...attempt, status: "ASSIGNED" as const })),
    select: { id: true, orderId: true, attemptNumber: true, status: true, assignedAt: true },
  });
  return new Map(
    attempts.map(({ orderId, assignedAt, ...attempt }) => [
      orderId,
      { ...attempt, assignedAt: assignedAt.toISOString() },
    ]),
  );
}

async function createAttempt(
  tx: Prisma.TransactionClient,
  data: Omit<Prisma.DeliveryAttemptCreateManyInput, "status">,
) {
  const attempts = await createAttempts(tx, [data]);
  return attempts.get(data.orderId)!;
}

// Withdrawn attempts count too, their numbers are never used again
async function getNextAttemptNumbers(tx: Prisma.TransactionClient, orderIds: string[]) {
  const used = await tx.deliveryAttempt.groupBy({
    by: ["orderId"],
    where: { orderId: { in: orderIds } },
    _max: { attemptNumber: true },
  });
  const latest = new Map(used.map(({ orderId, _max }) => [orderId, _max.attemptNumber ?? 0]));
  return new Map(orderIds.map((id) => [id, (latest.get(id) ?? 0) + 1]));
}

// The database's own limits, one active delivery for an order and one open trip for a driver,
// answer like any other change made at the same time
async function runDriverTransaction<T>(run: (tx: Prisma.TransactionClient) => Promise<T>) {
  try {
    return await runTransaction(run);
  } catch (error) {
    const isTaken = error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
    throw isTaken ? orderChanged() : error;
  }
}

// The order joins the driver's trip and stays IN_PROGRESS. The customer and the driver
// aren't told yet, that belongs to the moment the trip leaves
export const assignDriver = ({ orderId, adminId, driverId }: AssignDriverInput) =>
  runDriverTransaction(async (tx): Promise<AssignedDriverResult> => {
    const order = await moveOrder(tx, "ASSIGNED", orderId);
    const driver = await lockDriver(tx, driverId, canTakeNewOrder);
    const tripId = await joinPreparingTrip(tx, { driverId, adminId, at: order.updatedAt });

    const numbers = await getNextAttemptNumbers(tx, [orderId]);
    const attempt = await createAttempt(tx, {
      orderId,
      driverId: driver.id,
      tripId,
      assignedById: adminId,
      attemptNumber: numbers.get(orderId)!,
      assignedAt: order.updatedAt,
    });
    const result = await saveEvent(tx, "ASSIGNED", order, adminId, null);

    return { ...result, deliveryAttempt: { ...attempt, tripId, driver } };
  });

export const reassignDriver = ({
  orderId,
  adminId,
  driverId,
  expectedAttemptId,
}: ReassignDriverInput) =>
  runDriverTransaction(async (tx): Promise<AssignedDriverResult> => {
    const order = await moveOrder(tx, "REASSIGNED", orderId);

    const failure = await getOpenFailure(tx, orderId);
    if (failure.id !== expectedAttemptId) {
      throw new ConflictError("DELIVERY_ATTEMPT_CHANGED", "The order has a newer failed delivery");
    }

    const driver = await lockDriver(tx, driverId, canTakeOrderNow);
    await resolveFailure(tx, failure.id, {
      resolution: "REASSIGNED",
      resolvedAt: order.updatedAt,
      resolvedById: adminId,
    });

    // It leaves right away, without a trip
    const attempt = await createAttempt(tx, {
      orderId,
      driverId: driver.id,
      assignedById: adminId,
      attemptNumber: failure.attemptNumber + 1,
      assignedAt: order.updatedAt,
    });

    // The customer's notification is saved with the event
    const result = await saveEvent(tx, "REASSIGNED", order, adminId, null);
    await tx.notification.create({
      data: { recipientId: driver.id, eventId: result.eventId, type: "DRIVER_ASSIGNED" },
    });

    return { ...result, deliveryAttempt: { ...attempt, driver } };
  });

// Writes to the order without changing its status. That locks its row, the same as moveOrder does,
// and moves updatedAt
export async function lockOrderAs(
  tx: Prisma.TransactionClient,
  orderId: string,
  status: OrderStatus,
) {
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

const tripChanged = () => new ConflictError("TRIP_CHANGED", "The orders in the trip have changed");

// This order and the others still in its trip. Only to know which rows to lock
async function findTripOrderIds(tx: Prisma.TransactionClient, orderId: string) {
  const attempt = await tx.deliveryAttempt.findFirst({
    where: { orderId, status: "ASSIGNED" },
    select: { trip: { select: { attempts: { where: { status: "ASSIGNED" }, select: { orderId: true } } } } },
  });
  return [orderId, ...(attempt?.trip?.attempts.map((other) => other.orderId) ?? [])];
}

// Every delivery still in the trip, only if they are exactly the ones the admin reviewed.
// Call it after the locks
async function requireReviewedOrders(
  tx: Prisma.TransactionClient,
  tripId: string,
  expectedAttemptIds: string[],
  lockedOrderIds: string[],
) {
  const attempts = await tx.deliveryAttempt.findMany({
    where: { tripId, status: "ASSIGNED" },
    orderBy: { order: { number: "asc" } },
    select: { id: true, order: { select: { id: true, number: true, status: true, customerId: true } } },
  });

  const expected = new Set(expectedAttemptIds);
  const isSame =
    attempts.length === expectedAttemptIds.length &&
    attempts.every(({ id, order }) => expected.has(id) && lockedOrderIds.includes(order.id));
  if (!isSame) throw tripChanged();
  if (attempts.some(({ order }) => order.status !== "OUT_FOR_DELIVERY")) throw orderChanged();

  return attempts;
}

// Takes an order that is on the way from one driver and gives it to another, for a breakdown or an
// accident. With expectedTripAttemptIds every order still in the trip goes too. The status stays,
// and the driver who has them now doesn't need to be available
export const replaceDriver = ({
  orderId,
  adminId,
  driverId,
  expectedAttemptId,
  expectedTripAttemptIds,
  reason,
}: ReplaceDriverInput) =>
  runDriverTransaction(async (tx): Promise<ReplacedDriverResult> => {
    // All the orders first, then the driver, then the trip. The same as everywhere else
    const lockedIds = expectedTripAttemptIds ? await findTripOrderIds(tx, orderId) : [orderId];
    if (expectedTripAttemptIds) await lockOrders(tx, lockedIds);
    const { customerId, ...order } = await lockOrderAs(tx, orderId, "OUT_FOR_DELIVERY");

    // Read after the lock, so a replacement that just ended is seen
    const [active, ...others] = await tx.deliveryAttempt.findMany({
      where: { orderId, status: "ASSIGNED" },
      select: { id: true, driverId: true, tripId: true },
    });
    if (!active || others.length > 0) throw orderChanged();
    if (active.id !== expectedAttemptId) {
      throw new ConflictError("DELIVERY_ATTEMPT_CHANGED", "The order has a newer delivery attempt");
    }
    if (active.driverId === driverId) {
      throw new ConflictError("DRIVER_ALREADY_ASSIGNED", "This driver already has the order");
    }
    // A delivery from before trips has no others to take along
    if (expectedTripAttemptIds && !active.tripId) throw tripChanged();

    const driver = await lockDriver(tx, driverId, canTakeOrderNow);

    // Results of the trip's other orders wait here, so it is counted right at the end
    if (active.tripId) {
      await lockTrip(tx, active.tripId);
      const source = await tx.deliveryTrip.findUnique({
        where: { id: active.tripId },
        select: { status: true },
      });
      if (source?.status !== "ON_THE_WAY") throw orderChanged();
    }

    const moving: { id: string; order: { id: string; number: number; customerId: string | null } }[] =
      expectedTripAttemptIds && active.tripId
        ? await requireReviewedOrders(tx, active.tripId, expectedTripAttemptIds, lockedIds)
        : [{ id: active.id, order: { id: orderId, number: order.number, customerId } }];

    const at = order.updatedAt;
    const otherIds = moving.map((attempt) => attempt.order.id).filter((id) => id !== orderId);
    if (otherIds.length > 0) {
      const touched = await tx.order.updateMany({
        where: { id: { in: otherIds }, status: "OUT_FOR_DELIVERY" },
        data: { updatedAt: at },
      });
      if (touched.count !== otherIds.length) throw orderChanged();
    }

    // Only the status and the end time, so the history still says who had them and since when
    const { count } = await tx.deliveryAttempt.updateMany({
      where: { id: { in: moving.map(({ id }) => id) }, status: "ASSIGNED" },
      data: { status: "CANCELLED", completedAt: at },
    });
    if (count !== moving.length) throw orderChanged();

    // The orders already left the restaurant, so the new driver's trip starts on the road without Go.
    // A delivery from before trips stays without one
    const trip = active.tripId
      ? await tx.deliveryTrip.create({
          data: {
            driverId: driver.id,
            status: "ON_THE_WAY",
            createdById: adminId,
            createdAt: at,
            dispatchedById: adminId,
            dispatchedAt: at,
          },
          select: { id: true },
        })
      : null;

    // A fixed number of queries, so a big trip doesn't run out of the transaction's time
    const movedIds = moving.map((attempt) => attempt.order.id);
    const numbers = await getNextAttemptNumbers(tx, movedIds);
    const attempts = await createAttempts(
      tx,
      movedIds.map((id) => ({
        orderId: id,
        driverId: driver.id,
        tripId: trip?.id,
        assignedById: adminId,
        attemptNumber: numbers.get(id)!,
        assignedAt: at,
      })),
    );
    // The same status on both sides is how this differs from trying again after a failure
    const events = await tx.orderEvent.createManyAndReturn({
      data: movedIds.map((id) => ({
        orderId: id,
        actorId: adminId,
        action: "REASSIGNED" as const,
        fromStatus: "OUT_FOR_DELIVERY" as const,
        toStatus: "OUT_FOR_DELIVERY" as const,
        reason,
        createdAt: at,
      })),
      select: { id: true, orderId: true },
    });
    const eventIds = new Map(events.map((event) => [event.orderId, event.id]));

    const transferred = moving.map(({ order: moved }) => ({
      id: moved.id,
      number: moved.number,
      customerId: moved.customerId,
      attempt: attempts.get(moved.id)!,
      eventId: eventIds.get(moved.id)!,
    }));
    const notifications = transferred.flatMap(
      ({ customerId: recipient, eventId }): Prisma.NotificationCreateManyInput[] => [
        { recipientId: active.driverId, eventId, type: "ASSIGNMENT_CANCELLED" },
        { recipientId: driver.id, eventId, type: "DRIVER_ASSIGNED" },
        ...(recipient
          ? [{ recipientId: recipient, eventId, type: "ASSIGNMENT_UPDATED" as const }]
          : []),
      ],
    );
    await tx.notification.createMany({ data: notifications });
    // Nothing left in the old trip ends it
    if (active.tripId) await completeTripIfDone(tx, active.tripId);

    const own = transferred.find(({ id }) => id === orderId)!;
    return {
      ...order,
      action: "REASSIGNED",
      eventId: own.eventId,
      updatedAt: at.toISOString(),
      deliveryAttempt: { ...own.attempt, ...(trip && { tripId: trip.id }), driver },
      previousDriverId: active.driverId,
      ...(trip && {
        transferredOrders: transferred.map(({ id, number, attempt, eventId }) => ({
          id,
          number,
          attemptId: attempt.id,
          eventId,
        })),
      }),
    };
  });
