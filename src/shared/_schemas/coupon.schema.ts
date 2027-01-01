import { z } from "zod";
import { toLatinDigits } from "./admin-products.schema";
import { checkoutInputSchema } from "./checkout.schema";

export const couponCodePattern = /^[A-Z0-9]{3,20}$/;

// "ramadan٢٠" and "RAMADAN20" are the same code
export const normalizeCouponCode = (code: string) => toLatinDigits(code.trim()).toUpperCase();

// What a customer typed. A code that can't exist is not an error here, it gets the same answer as an unknown one
export const typedCouponSchema = z.string().trim().min(1).max(50).transform(normalizeCouponCode);

export const couponPreviewSchema = z.strictObject({
  couponCode: typedCouponSchema,
  items: checkoutInputSchema.shape.items,
});
