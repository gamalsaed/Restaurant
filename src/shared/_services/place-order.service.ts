import "server-only";

import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { activeWithRole, isAccountBlocked } from "@/lib/permissions";
import prisma from "@/lib/prisma";
import type { CheckoutItem } from "../_types/checkout.types";
import type { PlacedOrder, PlaceOrderRequest } from "../_types/place-order.types";
import { CheckoutError, ConflictError, ServiceError } from "../_utils/service-error.utils";
import { validateAndPriceCheckout } from "./checkout.service";

const orderSelect = {
  id: true,
  number: true,
  status: true,
  paymentMethod: true,
  paymentStatus: true,
  subtotal: true,
  deliveryFee: true,
  total: true,
  createdAt: true,
} satisfies Prisma.OrderSelect;

type OrderRow = Prisma.OrderGetPayload<{ select: typeof orderSelect }>;

const toPlacedOrder = (order: OrderRow, replayed: boolean): PlacedOrder => ({
  ...order,
  subtotal: order.subtotal.toFixed(2),
  deliveryFee: order.deliveryFee.toFixed(2),
  total: order.total.toFixed(2),
  createdAt: order.createdAt.toISOString(),
  replayed,
});

async function findSavedOrder(
  { customerId, submissionKey }: PlaceOrderRequest,
  db: Prisma.TransactionClient = prisma,
) {
  const order = await db.order.findUnique({
    where: { customerId_submissionKey: { customerId, submissionKey } },
    select: orderSelect,
  });
  return order && toPlacedOrder(order, true);
}

async function getOpenRestaurant(tx: Prisma.TransactionClient) {
  const settings = await tx.restaurantSettings.findUnique({
    where: { id: "restaurant" },
    select: { isOpen: true, minimumOrderAmount: true, notifyNewOrders: true },
  });
  if (!settings) throw new CheckoutError("RESTAURANT_NOT_CONFIGURED");
  if (!settings.isOpen) throw new CheckoutError("RESTAURANT_CLOSED");

  return settings;
}

// The session was checked before this, but an admin may be closing the account right now.
// The lock makes a suspension or an archive wait for this order, or this order wait for it
async function lockActiveCustomer(tx: Prisma.TransactionClient, customerId: string) {
  await tx.$queryRaw`SELECT "id" FROM "user" WHERE "id" = ${customerId} FOR SHARE`;
  const account = await tx.user.findUnique({
    where: { id: customerId },
    select: { banned: true, banExpires: true, archivedAt: true },
  });
  if (!account || isAccountBlocked(account)) throw new CheckoutError("ACCOUNT_NOT_ACTIVE");
}

// Slugs have no column, so every field is written out
const toOrderItem = (item: CheckoutItem) => ({
  productId: item.productId,
  variantId: item.variantId,
  productNameAr: item.productNameAr,
  productNameEn: item.productNameEn,
  categoryNameAr: item.categoryNameAr,
  variantNameAr: item.variantNameAr,
  variantNameEn: item.variantNameEn,
  quantity: item.quantity,
  weightGrams: item.weightGrams,
  unitPrice: item.unitPrice,
  lineTotal: item.lineTotal,
  customerNotes: item.customerNotes,
  extras: {
    createMany: {
      data: item.extras.map((extra) => ({
        extraProductId: extra.extraProductId,
        nameAr: extra.nameAr,
        nameEn: extra.nameEn,
        quantityPerItem: extra.quantityPerItem,
        unitPrice: extra.unitPrice,
      })),
    },
  },
});

async function notifyAdmins(tx: Prisma.TransactionClient, eventId: string, customerId: string) {
  const admins = await tx.user.findMany({
    // An admin can order too. The customer feed shows people the NEW_ORDER of their own orders,
    // so this one would show up there
    where: { ...activeWithRole("admin"), id: { not: customerId } },
    select: { id: true },
  });
  await tx.notification.createMany({
    data: admins.map(({ id }) => ({ recipientId: id, eventId, type: "NEW_ORDER" as const })),
  });
}

async function createOrder(
  tx: Prisma.TransactionClient,
  { customerId, submissionKey, input }: PlaceOrderRequest,
): Promise<PlacedOrder> {
  await lockActiveCustomer(tx, customerId);
  const { minimumOrderAmount, notifyNewOrders } = await getOpenRestaurant(tx);
  const checkout = await validateAndPriceCheckout({ customerId, input }, tx);

  // Only the food counts, a far address doesn't help to reach it
  if (minimumOrderAmount.greaterThan(checkout.subtotal)) {
    throw new CheckoutError(
      "MINIMUM_ORDER_NOT_REACHED",
      undefined,
      minimumOrderAmount.toFixed(2),
    );
  }

  const { deliveryAddress, zone, items } = checkout;
  const order = await tx.order.create({
    data: {
      customerId,
      customerName: checkout.customerName,
      customerPhone: checkout.customerPhone,
      status: "PENDING",
      paymentMethod: checkout.paymentMethod,
      paymentStatus: "UNPAID",
      subtotal: checkout.subtotal,
      deliveryFee: checkout.deliveryFee,
      total: checkout.total,
      submissionKey,
      deliveryAddress: { create: { ...deliveryAddress, zoneName: zone.nameAr } },
      items: { create: items.map(toOrderItem) },
    },
    select: orderSelect,
  });

  const event = await tx.orderEvent.create({
    data: {
      orderId: order.id,
      actorId: customerId,
      action: "CREATED",
      toStatus: "PENDING",
      createdAt: order.createdAt,
    },
    select: { id: true },
  });
  if (notifyNewOrders) await notifyAdmins(tx, event.id, customerId);

  return toPlacedOrder(order, false);
}

// What Prisma says when this customer already used this key. Any other duplicate is a real error
const sameSubmissionSchema = z.object({
  driverAdapterError: z.object({
    cause: z.object({
      constraint: z.object({ index: z.literal("Order_customerId_submissionKey_key") }),
    }),
  }),
});

const hasCode = (error: unknown, ...codes: string[]) =>
  error instanceof Prisma.PrismaClientKnownRequestError && codes.includes(error.code);

const isSameSubmission = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === "P2002" &&
  sameSubmissionSchema.safeParse(error.meta).success;

// Check requireCustomerMutation before calling it.
// The same customer and key always give the same order, however many times it is sent
export async function placeOrder(request: PlaceOrderRequest): Promise<PlacedOrder> {
  try {
    return await prisma.$transaction(
      // First of all, so a retry still finds its order after the restaurant closed or a price changed
      async (tx) => (await findSavedOrder(request, tx)) ?? createOrder(tx, request),
      // A big cart is many inserts, the default 5 seconds can be too short for a far database
      { isolationLevel: "ReadCommitted", timeout: 15_000 },
    );
  } catch (error) {
    // P2034 is a conflict with another transaction, P2028 is no free connection or no time left
    const isTemporary = hasCode(error, "P2034", "P2028");
    const isRefused = error instanceof CheckoutError || error instanceof ServiceError;

    // The same order sent twice at once: the other request can finish while this one is still checking
    if (isTemporary || isRefused || isSameSubmission(error)) {
      const saved = await findSavedOrder(request);
      if (saved) return saved;
    }

    if (isTemporary) {
      throw new ConflictError("ORDER_NOT_SAVED", "The order was not saved, send it again");
    }
    throw error;
  }
}
