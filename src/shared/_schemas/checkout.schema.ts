import { z } from "zod";
import { addressSchema } from "./address.schema";

// Works for menu slugs and for the ids Prisma makes
const identifier = z.string().max(100).regex(/^[\w-]+$/);

// Line breaks are fine in a note. Postgres can't store a null character, or half of an emoji
const isCleanText = (value: string | null) =>
  value === null || (value.isWellFormed() && !/(?![\n\r\t])\p{Cc}/u.test(value));

// Same limits as a saved address
const { buildingNumber, floor, apartment, landmark, deliveryNotes } = addressSchema.shape;
const optionalDetail = (schema: typeof floor) =>
  schema.transform((value) => value ?? null).refine(isCleanText);

// Checkout refuses more lines, or more pieces of one line
export const maxCartItems = 50;
export const maxItemQuantity = 100;

export const checkoutItemSchema = z.strictObject({
  productSlug: identifier,
  variantId: identifier.nullish().transform((value) => value ?? null),
  weightGrams: z.int().positive().nullish().transform((value) => value ?? null),
  extraSlugs: z
    .array(identifier)
    .max(20)
    .refine((slugs) => new Set(slugs).size === slugs.length)
    .default([]),
  customerNotes: z
    .string()
    .trim()
    .max(500)
    .nullish()
    .transform((value) => value || null)
    .refine(isCleanText),
  quantity: z.int().positive().max(maxItemQuantity),
});

// Only what the customer chooses. Strict, so a request that also sends a price or a customer id is refused
export const checkoutInputSchema = z.strictObject({
  addressId: identifier,
  buildingNumber: buildingNumber.pipe(z.string().refine(isCleanText)),
  floor: optionalDetail(floor),
  apartment: optionalDetail(apartment),
  landmark: optionalDetail(landmark),
  deliveryNotes: optionalDetail(deliveryNotes),
  items: z.array(checkoutItemSchema).min(1).max(maxCartItems),
});

// Same rules as sign-up and the profile page. Older accounts can still have no phone
export const customerContactSchema = z.object({
  name: z.string().trim().min(3),
  phoneNumber: z.string().trim().regex(/^01[0125][0-9]{8}$/),
});

export type CheckoutInput = z.output<typeof checkoutInputSchema>;
export type CheckoutInputItem = CheckoutInput["items"][number];
