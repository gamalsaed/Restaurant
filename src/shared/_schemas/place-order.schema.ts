import { z } from "zod";

// Only the key is checked here. Everything else goes to the checkout service, which refuses unknown fields
export const placeOrderSchema = z.looseObject({
  // One UUID per order. Sending it again returns the same order, so a changed cart or address needs a new one
  submissionKey: z.uuid().toLowerCase(),
});
