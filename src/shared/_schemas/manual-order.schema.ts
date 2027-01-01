import { z } from "zod";
import { addressSchema } from "./address.schema";
import { checkoutInputSchema, customerContactSchema } from "./checkout.schema";
import { placeOrderSchema } from "./place-order.schema";

const id = z.string().min(1).max(128);
const phoneNumber = customerContactSchema.shape.phoneNumber;
const draft = z.strictObject({
  source: z.enum(["PHONE", "WHATSAPP", "IN_STORE"]),
  buyer: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("registered"), id, phoneNumber }),
    z.strictObject({ kind: z.literal("guest"), id: id.optional(), phoneNumber,
      name: customerContactSchema.shape.name.max(100).regex(/^[^\p{Cc}]+$/u) }),
  ]),
  destination: addressSchema.pick({ latitude: true, longitude: true, formattedAddress: true }).strict()
    .refine(value => value.formattedAddress.isWellFormed() && !value.formattedAddress.includes("\0")),
  input: checkoutInputSchema.omit({ addressId: true }),
  submissionKey: placeOrderSchema.shape.submissionKey,
  couponCode: placeOrderSchema.shape.couponCode,
});
export const manualOrderSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("lookup"), phoneNumber }),
  draft.extend({ action: z.literal("preview") }),
  draft.extend({
    action: z.literal("place"),
    expectedSubtotal: placeOrderSchema.shape.expectedSubtotal.unwrap(),
    expectedDeliveryFee: placeOrderSchema.shape.expectedDeliveryFee.unwrap(),
    expectedDiscount: placeOrderSchema.shape.expectedDiscount.unwrap(),
    expectedLineTotals: placeOrderSchema.shape.expectedLineTotals.unwrap(),
  }),
]);
export type ManualInput = z.output<typeof manualOrderSchema>;
