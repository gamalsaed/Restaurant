import "server-only";

import { getToday } from "@/app/[locale]/(admin)/admin/orders/_utils/orders-filters.utils";
import { toTimeZone } from "@/features/admin-orders/_services/restaurant-settings.service";
import type { Prisma } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import { couponCodePattern } from "../_schemas/coupon.schema";
import type { CouponPreview, CouponPreviewRequest } from "../_types/coupon.types";
import { priceCheckout } from "../_utils/checkout-pricing.utils";
import { CheckoutError } from "../_utils/service-error.utils";
import { getCheckoutProducts } from "./checkout-catalog.service";

// Check requireCustomer before calling these. customerId comes from the session, never from the request

// An order is the use of its coupon, so nothing has to be given back by hand: a rejected or cancelled
// one just stops counting. A failed delivery still counts, after it's closed too
export const usesCoupon = {
  status: { notIn: ["REJECTED", "CANCELLED"] },
} satisfies Prisma.OrderWhereInput;

// Wrong codes one customer may try. Counted in this server instance's memory only
const maxWrongCodes = 10;
const limitWindow = 10 * 60 * 1000;
const maxTrackedCustomers = 1000;
const wrongCodes = new Map<string, number[]>();

function countWrongCode(customerId: string) {
  const now = Date.now();
  const recent = (wrongCodes.get(customerId) ?? []).filter((time) => now - time < limitWindow);
  if (recent.length >= maxWrongCodes) throw new CheckoutError("COUPON_RATE_LIMITED");

  // Delete first, so the customer who tried longest ago stays at the front
  wrongCodes.delete(customerId);
  wrongCodes.set(customerId, [...recent, now]);
  if (wrongCodes.size > maxTrackedCustomers) {
    const [oldest] = wrongCodes.keys();
    wrongCodes.delete(oldest);
  }
}

const forgetLastCode = (customerId: string) =>
  wrongCodes.set(customerId, (wrongCodes.get(customerId) ?? []).slice(0, -1));

const toDay = (date: Date) => date.toISOString().slice(0, 10);

async function findCoupon(code: string, db: Prisma.TransactionClient) {
  if (!couponCodePattern.test(code)) return null;
  const coupon = await db.coupon.findUnique({ where: { code } });
  if (!coupon?.isActive) return null;

  const settings = await db.restaurantSettings.findUnique({
    where: { id: "restaurant" },
    select: { timezone: true },
  });
  const today = getToday(toTimeZone(settings?.timezone));
  if (today < toDay(coupon.startsOn) || today > toDay(coupon.endsOn)) return null;

  const uses = { couponId: coupon.id, ...usesCoupon };
  const isUsedUp =
    coupon.maxUses !== null && (await db.order.count({ where: uses })) >= coupon.maxUses;
  return isUsedUp ? null : coupon;
}

// The coupon if this customer can use it now. What it takes off is priceCheckout's part.
// Only an order holds a place, so pass its transaction as db after lockCoupon
export async function requireCoupon(
  customerId: string,
  code: string,
  db: Prisma.TransactionClient = prisma,
) {
  // Counted before looking, or many guesses sent at once would all get through
  countWrongCode(customerId);
  const coupon = await findCoupon(code, db);
  if (!coupon) throw new CheckoutError("COUPON_NOT_AVAILABLE");
  forgetLastCode(customerId);

  const { id, maxUsesPerCustomer } = coupon;
  if (
    maxUsesPerCustomer !== null &&
    (await db.order.count({ where: { couponId: id, customerId, ...usesCoupon } })) >= maxUsesPerCustomer
  ) {
    throw new CheckoutError("COUPON_ALREADY_USED");
  }
  return coupon;
}

// Two orders for the last use: the second waits here until the first is saved, then counts it.
// Needs ReadCommitted, or it would count without seeing that order
export const lockCoupon = (tx: Prisma.TransactionClient, code: string) =>
  tx.$queryRaw`SELECT "id" FROM "Coupon" WHERE "code" = ${code} FOR UPDATE`;

// Holds no place for the customer. The order checks everything again
export async function previewCoupon({
  customerId,
  couponCode,
  items,
}: CouponPreviewRequest): Promise<CouponPreview> {
  const coupon = await requireCoupon(customerId, couponCode);
  const products = await getCheckoutProducts(items.map(({ productSlug }) => productSlug));
  const { subtotal, discount } = priceCheckout(items, products, 0, Date.now(), coupon);
  return { couponCode: coupon.code, subtotal, discount };
}
