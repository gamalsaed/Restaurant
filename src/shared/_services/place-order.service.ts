import "server-only";

import { z } from "zod";
import {
  getDeliveryQuote,
  readQuoteInputs,
} from "@/features/delivery-pricing/_services/delivery-quote.service";
import type { DeliveryQuote } from "@/features/delivery-pricing/_types/delivery-pricing.types";
import { isQuoteCurrent } from "@/features/delivery-pricing/_utils/delivery-pricing.utils";
import { Prisma } from "@/generated/prisma/client";
import { activeStaffWith, isAccountBlocked } from "@/lib/permissions";
import prisma from "@/lib/prisma";
import type { CheckoutItem, CheckoutPrices } from "../_types/checkout.types";
import type { PlacedOrder, PlaceOrderRequest } from "../_types/place-order.types";
import {
  CheckoutError,
  ConflictError,
  DeliveryPricingError,
  ServiceError,
} from "../_utils/service-error.utils";
import { lockCustomerAddress } from "./address.service";
import {
  addressChanged,
  parseCheckoutInput,
  validateAndPriceCheckout,
} from "./checkout.service";
import { lockCoupon, requireCoupon } from "./coupon.service";
import { getOpenRestaurant } from "./open-restaurant.service";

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
} satisfies Prisma.OrderSelect;

type OrderRow = Prisma.OrderGetPayload<{ select: typeof orderSelect }>;

const toPlacedOrder = (order: OrderRow, replayed: boolean): PlacedOrder => ({
  ...order,
  subtotal: order.subtotal.toFixed(2),
  discount: order.discount.toFixed(2),
  deliveryFee: order.deliveryFee.toFixed(2),
  total: order.total.toFixed(2),
  createdAt: order.createdAt.toISOString(),
  replayed,
});

async function findSavedOrder(
  { customerId, submissionKey, manual }: PlaceOrderRequest,
  db: Prisma.TransactionClient = prisma,
) {
  const order = await db.order.findUnique({
    where: manual ? { operatorId_submissionKey: { operatorId: manual.operatorId, submissionKey } } : { customerId_submissionKey: { customerId, submissionKey } },
    select: orderSelect,
  });
  return order && toPlacedOrder(order, true);
}

// The session was checked before this, but an admin may be closing the account right now.
// The lock makes a suspension or an archive wait for this order, or this order wait for it
async function lockActiveCustomer(tx: Prisma.TransactionClient, customerId: string, phoneNumber?: string) {
  await tx.$queryRaw`SELECT "id" FROM "user" WHERE "id" = ${customerId} FOR SHARE`;
  const account = await tx.user.findUnique({
    where: { id: customerId },
    select: { role: true, phoneNumber: true, banned: true, banExpires: true, archivedAt: true },
  });
  if (!account || (phoneNumber && (account.role !== "user" || account.phoneNumber !== phoneNumber)) || isAccountBlocked(account)) throw new CheckoutError("ACCOUNT_NOT_ACTIVE");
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

// Whoever works on orders
async function notifyAdmins(tx: Prisma.TransactionClient, eventId: string) {
  const admins = await tx.user.findMany({
    where: activeStaffWith("orders.view"),
    select: { id: true },
  });
  await tx.notification.createMany({
    data: admins.map(({ id }) => ({ recipientId: id, eventId, type: "NEW_ORDER" as const })),
  });
}

// The customer agreed to the amounts on the screen, so other ones are never charged silently
function requireSeenPrices(
  { items, subtotal, discount }: CheckoutPrices,
  { expectedSubtotal, expectedLineTotals, couponCode, expectedDiscount }: PlaceOrderRequest,
) {
  const isNewSubtotal =
    expectedSubtotal !== undefined && !new Prisma.Decimal(subtotal).equals(expectedSubtotal);
  const isNewLineTotal =
    expectedLineTotals !== undefined &&
    (expectedLineTotals.length !== items.length ||
      items.some(({ lineTotal }, index) => !new Prisma.Decimal(lineTotal).equals(expectedLineTotals[index])));
  if (isNewSubtotal || isNewLineTotal) {
    throw new ConflictError("ORDER_PRICE_CHANGED", "The prices have changed");
  }
  // Saying nothing is only fine without a coupon, as before coupons
  const wasDiscountSeen =
    expectedDiscount === undefined
      ? couponCode === undefined
      : new Prisma.Decimal(discount).equals(expectedDiscount);
  if (!wasDiscountSeen) {
    throw new ConflictError("COUPON_DISCOUNT_CHANGED", "The coupon discount has changed");
  }
}

// Everything about a new order that doesn't need the routing provider.
// Outside a transaction the lock ends at once, then this only reads
async function checkOrder(
  db: Prisma.TransactionClient,
  request: PlaceOrderRequest,
  quote?: DeliveryQuote,
  preview = false,
) {
  const { customerId, input, expectedAddressVersion, couponCode } = request;
  const manual = request.manual;
  if (!manual?.guest) await lockActiveCustomer(db, customerId, manual?.phoneNumber);
  if (manual?.guest?.id) {
    const found = await db.guest.findFirst({
      where: { id: manual.guest.id, phoneNumber: manual.phoneNumber, name: manual.guest.name },
      select: { id: true },
    });
    if (!found) throw new ServiceError("not-found", "Guest not found");
  }
  const { minimumOrderAmount, notifyNewOrders } = await getOpenRestaurant(db);
  const coupon =
    couponCode === undefined ? undefined : await requireCoupon(customerId, couponCode, db);
  // A guest has no verified account for enforcing a per-customer limit.
  if (manual?.guest && coupon && coupon.maxUsesPerCustomer !== null) {
    throw new CheckoutError("COUPON_NOT_AVAILABLE");
  }
  const addressVersions = [expectedAddressVersion, quote?.addressVersion].filter(
    (version): version is string => version !== undefined,
  );
  const checkout = await validateAndPriceCheckout({ customerId, input }, db, {
    destination: manual?.destination,
    guest: manual?.guest,
    deliveryFee: quote?.deliveryFee,
    addressVersions,
    coupon,
  });
  if (!preview) requireSeenPrices(checkout, request);

  // Only the food counts, before the coupon. A far address doesn't help to reach it
  if (minimumOrderAmount.greaterThan(checkout.subtotal)) {
    throw new CheckoutError(
      "MINIMUM_ORDER_NOT_REACHED",
      undefined,
      minimumOrderAmount.toFixed(2),
    );
  }

  return { notifyNewOrders, checkout, coupon };
}

// The fee was worked out before the transaction. It has to fit what is saved now,
// and be the one the customer saw
async function requireReviewedQuote(
  tx: Prisma.TransactionClient,
  { customerId, expectedDeliveryFee, expectedAddressVersion, manual }: PlaceOrderRequest,
  addressId: string,
  quote: DeliveryQuote,
) {
  // A distance price depends on the exact place, so the customer has to say which one they saw.
  // A zone price still takes requests without it
  if (quote.pricingSource === "DISTANCE" && expectedAddressVersion === undefined) {
    throw addressChanged();
  }
  const current = await readQuoteInputs({ customerId, addressId, destination: manual?.destination }, tx);
  // Saying nothing is only fine for a zone price, as before distance pricing
  const wasSeen =
    expectedDeliveryFee === undefined
      ? quote.pricingSource === "ZONE"
      : quote.deliveryFee.equals(expectedDeliveryFee);
  if (!wasSeen || !isQuoteCurrent(quote, current)) {
    throw new ConflictError("DELIVERY_FEE_CHANGED", "The delivery fee has changed");
  }
}

async function createOrder(
  tx: Prisma.TransactionClient,
  request: PlaceOrderRequest,
  addressId: string,
  quote: DeliveryQuote,
): Promise<PlacedOrder> {
  const { customerId, submissionKey, couponCode } = request;
  // A change of the prices or the opening state now waits until this order is saved
  await tx.$queryRaw`SELECT "id" FROM "RestaurantSettings" WHERE "id" = 'restaurant' FOR SHARE`;
  // Locked before it is read, so what gets checked is what gets saved
  const { manual } = request;
  if (!manual) await lockCustomerAddress(tx, customerId, addressId);
  if (couponCode !== undefined) await lockCoupon(tx, couponCode);
  const { notifyNewOrders, checkout, coupon } = await checkOrder(tx, request, quote);
  await requireReviewedQuote(tx, request, addressId, quote);

  const { deliveryAddress, zone, items } = checkout;
  const guest = manual?.guest;
  const guestId = guest && (guest.id ?? (await tx.guest.create({
    data: { name: guest.name, phoneNumber: guest.phoneNumber }, select: { id: true },
  })).id);
  const order = await tx.order.create({
    data: {
      guestId,
      customerId: guest ? null : customerId,
      operatorId: manual?.operatorId,
      source: manual?.source,
      customerName: checkout.customerName,
      customerPhone: checkout.customerPhone,
      status: "PENDING",
      paymentMethod: checkout.paymentMethod,
      paymentStatus: "UNPAID",
      subtotal: checkout.subtotal,
      couponId: coupon?.id,
      couponCode: coupon?.code,
      discount: checkout.discount,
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
      actorId: manual?.operatorId ?? customerId,
      action: "CREATED",
      toStatus: "PENDING",
      createdAt: order.createdAt,
    },
    select: { id: true },
  });
  if (notifyNewOrders) await notifyAdmins(tx, event.id);

  return toPlacedOrder(order, false);
}

// What Prisma says when this customer already used this key. Any other duplicate is a real error
const sameSubmissionSchema = z.object({
  driverAdapterError: z.object({
    cause: z.object({
      constraint: z.object({ index: z.enum(["Order_customerId_submissionKey_key", "Order_operatorId_submissionKey_key"]) }),
    }),
  }),
});

const hasCode = (error: unknown, ...codes: string[]) =>
  error instanceof Prisma.PrismaClientKnownRequestError && codes.includes(error.code);

const isSameSubmission = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === "P2002" &&
  sameSubmissionSchema.safeParse(error.meta).success;

export async function previewManualOrder(request: PlaceOrderRequest) {
  if (!request.manual) throw new Error("Missing operator");
  await checkOrder(prisma, request, undefined, true);
  const quote = await getDeliveryQuote({
    customerId: request.manual.operatorId, addressId: "manual", destination: request.manual.destination,
  });
  const { checkout } = await checkOrder(prisma, request, quote, true);
  return {
    expectedSubtotal: checkout.subtotal, expectedDiscount: checkout.discount,
    expectedDeliveryFee: checkout.deliveryFee, expectedLineTotals: checkout.items.map(item => item.lineTotal),
    total: checkout.total,
  };
}

// Protected by requireCustomerMutation or the manual order route.
// The same customer and key always give the same order, however many times it is sent
export async function placeOrder(request: PlaceOrderRequest): Promise<PlacedOrder> {
  // First of all, so a retry finds its order whatever changed since, even with the router down
  const existing = await findSavedOrder(request);
  if (existing) return existing;

  try {
    // Refuses what can't be ordered before a routing request is spent on it
    await checkOrder(prisma, request);
    const { addressId } = parseCheckoutInput(request.input);
    // Outside the transaction, the routing provider can take seconds
    const quote = await getDeliveryQuote({ customerId: request.manual?.operatorId ?? request.customerId, addressId, destination: request.manual?.destination });

    return await prisma.$transaction(
      // Looked for again, the same order can have been saved in the meantime
      async (tx) =>
        (await findSavedOrder(request, tx)) ?? createOrder(tx, request, addressId, quote),
      // A big cart is many inserts, the default 5 seconds can be too short for a far database
      { isolationLevel: "ReadCommitted", timeout: 15_000 },
    );
  } catch (error) {
    // P2034 is a conflict with another transaction, P2028 is no free connection or no time left
    const isTemporary = hasCode(error, "P2034", "P2028");
    const isRefused = [CheckoutError, ServiceError, ConflictError, DeliveryPricingError].some(
      (refusal) => error instanceof refusal,
    );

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
