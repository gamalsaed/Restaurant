import { z } from "zod";

// Only these are checked here. Everything else goes to the checkout service, which refuses unknown fields
export const placeOrderSchema = z.looseObject({
  // One UUID per order. Sending it again returns the same order, so a changed cart or address needs a new one
  submissionKey: z.uuid().toLowerCase(),
  // The delivery fee the customer saw, only to notice that it changed
  expectedDeliveryFee: z.string().regex(/^\d{1,10}(\.\d{1,2})?$/).optional(),
  // updatedAt of the saved address as toISOString writes it, so it can be compared as text
  expectedAddressVersion: z.iso.datetime({ precision: 3 }).optional(),
});
