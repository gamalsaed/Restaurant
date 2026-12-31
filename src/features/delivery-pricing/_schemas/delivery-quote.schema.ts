import { z } from "zod";
import { checkoutInputSchema } from "@/shared/_schemas/checkout.schema";
import type { DeliveryQuoteResponse } from "../_types/delivery-pricing.types";

// Strict, so a request that also sends a fee, a distance or a customer id is refused
export const deliveryQuoteRequestSchema = z.strictObject({
  addressId: checkoutInputSchema.shape.addressId,
});

export const deliveryQuoteResponseSchema: z.ZodType<DeliveryQuoteResponse> = z.object({
  success: z.literal(true),
  data: z.object({
    addressId: z.string(),
    addressVersion: z.iso.datetime({ precision: 3 }),
    pricingSource: z.enum(["ZONE", "DISTANCE"]),
    distanceMeters: z.number().nonnegative().nullable(),
    deliveryFee: z.string().regex(/^\d+\.\d{2}$/),
  }),
});
