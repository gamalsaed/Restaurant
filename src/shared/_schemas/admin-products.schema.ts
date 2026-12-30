import { z } from "zod";
import {
  isPageInRange,
  maxInt,
  pageFields,
  pageTooLarge,
} from "@/features/admin-orders/_schemas/admin-orders.schema";
import { categoryChangesSchema, categoryIdSchema } from "./admin-categories.schema";

export const productKinds = ["SANDWICH", "PLATE", "FIXED", "ADDON", "WEIGHT", "OTHER"] as const;

// These have a price of their own. The others get theirs from the choices
export const hasOwnPrice = (kind: string) => ["FIXED", "ADDON", "WEIGHT"].includes(kind);

// The form passes its translated messages, the rules stay the same for the API
type ProductMessages = {
  nameArRequired?: string;
  categoryRequired?: string;
  tooLong?: (max: number) => string;
  invalidText?: string;
  invalidImage?: string;
  invalidPrice?: string;
  invalidOrder?: string;
};

// A picture inside this site, like /images/products/burger.jpg. The customer menu shows nothing else
const isLocalImage = (value: string) =>
  /^\/(?!\/)[^\s\\?#%\p{Cc}]+\.(?:jpe?g|png|webp|avif|gif)$/iu.test(value) &&
  !value.split("/").includes("..");

// Arabic keyboards write ٢٥٫٥٠
const toLatinDigits = (value: string) =>
  value.replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))).replace("٫", ".");

// The saved image and price may be from before today's rules. Keeping them must not block the other fields.
// Only the form passes them, the API never takes a price it wouldn't accept as a new one
export function buildProductSchema(
  messages: ProductMessages = {},
  savedImage?: string | null,
  savedPrice?: string | null,
) {
  const text = (max: number) => z.string().trim().max(max, messages.tooLong?.(max));
  // No line breaks or hidden control characters. PostgreSQL can't even save some of them
  const name = text(100).regex(/^\P{Cc}*$/u, messages.invalidText);
  const description = text(1000)
    .regex(/^(?:[\n\r\t]|\P{Cc})*$/u, messages.invalidText)
    .transform((value) => value || null)
    .nullable();

  // Unknown keys like sku, slug, status or priceVerified are dropped
  return z.object({
    nameAr: name.min(1, messages.nameArRequired),
    nameEn: name.transform((value) => value || null).nullable(),
    descriptionAr: description,
    descriptionEn: description,
    imageUrl: text(500)
      .refine(
        (value) => !value || value === savedImage || isLocalImage(value),
        messages.invalidImage,
      )
      .transform((value) => value || null)
      .nullable(),
    categoryId: z.string(messages.categoryRequired).min(1, messages.categoryRequired).pipe(categoryIdSchema),
    kind: z.enum(productKinds),
    // Text, so no digit gets lost. Empty means unknown, and a free product is not allowed.
    // Whole pounds only, because the menu and checkout round to them. A saved price comes back as 45.00
    basePrice: z
      .string()
      .trim()
      .transform(toLatinDigits)
      .refine(
        (value) =>
          !value || value === savedPrice || (/^\d{1,10}(\.0{1,2})?$/.test(value) && Number(value) > 0),
        messages.invalidPrice,
      )
      .transform((value) => value || null)
      .nullable(),
    isAvailable: z.boolean(),
    isFeatured: z.boolean(),
    displayOrder: z.number(messages.invalidOrder).int(messages.invalidOrder).min(0, messages.invalidOrder).max(maxInt, messages.invalidOrder),
  });
}

const productSchema = buildProductSchema();

// The fields nobody has to fill in for a draft
export const newProductSchema = productSchema.extend({
  nameEn: productSchema.shape.nameEn.default(null),
  descriptionAr: productSchema.shape.descriptionAr.default(null),
  descriptionEn: productSchema.shape.descriptionEn.default(null),
  imageUrl: productSchema.shape.imageUrl.default(null),
  basePrice: productSchema.shape.basePrice.default(null),
  isAvailable: productSchema.shape.isAvailable.default(false),
  isFeatured: productSchema.shape.isFeatured.default(false),
  displayOrder: productSchema.shape.displayOrder.default(0),
});

// From the copy the admin opened, so an old copy can't replace newer changes
export const productVersionSchema = categoryChangesSchema.pick({ updatedAt: true });

// A field that isn't sent stays as it is
export const productChangesSchema = productSchema.partial().extend(productVersionSchema.shape);

export const productParamsSchema = z.object({ productId: categoryIdSchema });

export const adminProductsQuerySchema = z
  .object({
    ...pageFields,
    categoryId: categoryIdSchema.optional(),
    availability: z.enum(["available", "unavailable"]).optional(),
  })
  .refine(isPageInRange, pageTooLarge);

export type ProductInput = z.input<ReturnType<typeof buildProductSchema>>;
export type ProductData = z.output<ReturnType<typeof buildProductSchema>>;
export type NewProduct = z.output<typeof newProductSchema>;
export type ProductChanges = z.output<typeof productChangesSchema>;
export type AdminProductsQuery = z.output<typeof adminProductsQuerySchema>;
