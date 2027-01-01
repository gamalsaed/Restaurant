import { z } from "zod";
import { maxCartItems } from "./checkout.schema";
import { typedCouponSchema } from "./coupon.schema";

const money = z.string().regex(/^\d{1,10}(\.\d{1,2})?$/);

// Only these are checked here. Everything else goes to the checkout service, which refuses unknown fields
export const placeOrderSchema = z.looseObject({
  // One UUID per order. Sending it again returns the same order, so a changed cart or address needs a new one
  submissionKey: z.uuid().toLowerCase(),
  // The delivery fee the customer saw, only to notice that it changed
  expectedDeliveryFee: money.optional(),
  // The same for the food before the coupon. Older apps don't send it, so they aren't told about a new price
  expectedSubtotal: money.optional(),
  // And for each item, in the order of the items. Two changes can cancel out in the subtotal
  expectedLineTotals: z.array(money).max(maxCartItems).optional(),
  couponCode: typedCouponSchema.optional(),
  // Needed together with a coupon. The server works out the real one
  expectedDiscount: money.optional(),
  // updatedAt of the saved address as toISOString writes it, so it can be compared as text
  expectedAddressVersion: z.iso.datetime({ precision: 3 }).optional(),
});
