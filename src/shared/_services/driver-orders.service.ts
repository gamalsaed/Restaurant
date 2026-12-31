import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { getRestaurantSettings } from "@/features/admin-orders/_services/restaurant-settings.service";
import { getDriverAvailability } from "@/features/admin-orders/_utils/driver-availability.utils";
import { getPagination } from "@/features/admin-orders/_utils/pagination.utils";
import prisma from "@/lib/prisma";
import type {
  DeliveryReceipt,
  DriverAccount,
  DriverHistoryPage,
  DriverHistoryQuery,
  DriverOrderDetails,
  DriverOrders,
} from "../_types/driver-orders.types";
import { ServiceError } from "../_utils/service-error.utils";

// driverId must come from requireDriver in every function here, never from the request

// The same answer for an order that doesn't exist and one that is someone else's
export const deliveryNotFound = () => new ServiceError("not-found", "Delivery not found");

export async function getDriverAccount(driverId: string): Promise<DriverAccount> {
  const profile = await prisma.driverProfile.findUnique({
    where: { userId: driverId },
    select: {
      number: true,
      isAvailable: true,
      updatedAt: true,
      user: { select: { name: true, username: true, phoneNumber: true } },
      _count: { select: { attempts: { where: { status: "ASSIGNED" } } } },
    },
  });
  if (!profile) throw new ServiceError("not-found", "Driver not found");

  const { number, isAvailable, updatedAt, user, _count } = profile;
  return {
    id: driverId,
    number,
    name: user.name,
    username: user.username,
    phone: user.phoneNumber,
    isAvailable,
    availability: getDriverAvailability(isAvailable, _count.attempts),
    availabilityVersion: updatedAt.toISOString(),
  };
}

const inHand = (driverId: string) =>
  ({
    driverId,
    status: "ASSIGNED",
    order: { status: "OUT_FOR_DELIVERY" },
  }) satisfies Prisma.DeliveryAttemptWhereInput;

export async function getDriverOrders(driverId: string): Promise<DriverOrders> {
  const { timeZone } = await getRestaurantSettings();

  const [attempts, [today]] = await prisma.$transaction(
    [
      prisma.deliveryAttempt.findMany({
        where: inHand(driverId),
        orderBy: [{ assignedAt: "asc" }, { id: "asc" }],
        select: {
          id: true,
          assignedAt: true,
          order: {
            select: {
              number: true,
              customerName: true,
              customerPhone: true,
              total: true,
              deliveryAddress: { select: { formattedAddress: true, landmark: true, zoneName: true } },
            },
          },
        },
      }),
      // completedAt is saved in UTC, but the day starts at the restaurant's midnight
      prisma.$queryRaw<DriverOrders["today"][]>`
        SELECT
          COUNT(*) FILTER (WHERE "status" = 'DELIVERED')::int AS "delivered",
          COUNT(*) FILTER (WHERE "status" = 'FAILED')::int AS "failed"
        FROM "DeliveryAttempt"
        WHERE "driverId" = ${driverId}
          AND "completedAt" >= date_trunc('day', NOW() AT TIME ZONE ${timeZone}::text)
            AT TIME ZONE ${timeZone}::text AT TIME ZONE 'UTC'`,
    ],
    // The same moment for both, so an order is never missing from the list and the counts together
    { isolationLevel: "RepeatableRead" },
  );

  return {
    orders: attempts.map(({ id, assignedAt, order }) => ({
      attemptId: id,
      orderNumber: order.number,
      assignedAt: assignedAt.toISOString(),
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      address: order.deliveryAddress,
      total: order.total.toFixed(2),
    })),
    today,
  };
}

const receiptSelect = {
  id: true,
  status: true,
  completedAt: true,
  failureReason: true,
  failureNote: true,
  order: { select: { number: true, total: true, customerName: true } },
} satisfies Prisma.DeliveryAttemptSelect;

type FinishedAttempt = Prisma.DeliveryAttemptGetPayload<{ select: typeof receiptSelect }>;

function toReceipt({ id, status, completedAt, order, ...attempt }: FinishedAttempt): DeliveryReceipt {
  const base = {
    attemptId: id,
    orderNumber: order.number,
    completedAt: completedAt?.toISOString() ?? null,
  };
  return status === "DELIVERED"
    ? { ...base, status, collected: order.total.toFixed(2) }
    : {
        ...base,
        status: "FAILED",
        failureReason: attempt.failureReason,
        failureNote: attempt.failureNote,
      };
}

export async function getDriverOrder(
  driverId: string,
  attemptId: string,
): Promise<DriverOrderDetails> {
  const attempt = await prisma.deliveryAttempt.findFirst({
    where: { id: attemptId, ...inHand(driverId) },
    select: {
      assignedAt: true,
      order: {
        select: {
          number: true,
          customerName: true,
          customerPhone: true,
          total: true,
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
            orderBy: { id: "asc" },
            select: {
              id: true,
              productNameAr: true,
              productNameEn: true,
              variantNameAr: true,
              variantNameEn: true,
              quantity: true,
              weightGrams: true,
              extras: {
                orderBy: { id: "asc" },
                select: { id: true, nameAr: true, nameEn: true, quantityPerItem: true },
              },
            },
          },
        },
      },
    },
  });
  // Finished, withdrawn or not theirs. Only a finished one still has something to show
  if (!attempt) return getDeliveryReceipt(driverId, attemptId);

  const { order } = attempt;
  const address = order.deliveryAddress;
  return {
    status: "ASSIGNED",
    attemptId,
    orderNumber: order.number,
    assignedAt: attempt.assignedAt.toISOString(),
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    address: address && {
      ...address,
      latitude: address.latitude.toNumber(),
      longitude: address.longitude.toNumber(),
    },
    items: order.items,
    total: order.total.toFixed(2),
  };
}

async function getDeliveryReceipt(driverId: string, attemptId: string) {
  const attempt = await prisma.deliveryAttempt.findFirst({
    where: { id: attemptId, driverId, status: { in: ["DELIVERED", "FAILED"] } },
    select: receiptSelect,
  });
  if (!attempt) throw deliveryNotFound();

  return toReceipt(attempt);
}

export async function getDriverHistory(
  driverId: string,
  { page, limit, outcome }: DriverHistoryQuery,
): Promise<DriverHistoryPage> {
  const where = {
    driverId,
    status: outcome === "failed" ? "FAILED" : "DELIVERED",
  } satisfies Prisma.DeliveryAttemptWhereInput;

  const [attempts, total] = await prisma.$transaction(
    [
      prisma.deliveryAttempt.findMany({
        where,
        // The id keeps the order fixed when two ended at the same time
        orderBy: [{ completedAt: { sort: "desc", nulls: "last" } }, { id: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
        select: receiptSelect,
      }),
      prisma.deliveryAttempt.count({ where }),
    ],
    { isolationLevel: "RepeatableRead" },
  );

  return {
    data: attempts.map((attempt) => ({
      ...toReceipt(attempt),
      customerName: attempt.order.customerName,
    })),
    pagination: getPagination(page, limit, total),
  };
}
