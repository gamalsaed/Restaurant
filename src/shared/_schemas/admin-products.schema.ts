import { z } from "zod";
import {
  isPageInRange,
  maxInt,
  pageFields,
  pageTooLarge,
} from "@/features/admin-orders/_schemas/admin-orders.schema";
import { isProductImage } from "../_utils/product-image.utils";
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
  choiceNameRequired?: string;
  choiceNameRepeated?: string;
};

export const maxChoices = 30;

// Arabic keyboards write ٢٥٫٥٠
export const toLatinDigits = (value: string) =>
  value.replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))).replace("٫", ".");

// Text, so no digit gets lost. Empty means unknown, and a free product is not allowed
const priceText = z
  .string()
  .trim()
  .transform(toLatinDigits)
  .transform((value) => value || null)
  .nullable();

// Whole pounds only, because the menu and checkout round to them. A saved price comes back as 45.00
export const isPrice = (value: string | null | undefined, saved?: string | null) =>
  !value || value === saved || (/^\d{1,10}(\.0{1,2})?$/.test(value) && Number(value) > 0);

const text = (messages: ProductMessages, max: number) => z.string().trim().max(max, messages.tooLong?.(max));
// No line breaks or hidden control characters. PostgreSQL can't even save some of them
const name = (messages: ProductMessages) => text(messages, 100).regex(/^\P{Cc}*$/u, messages.invalidText);
const otherName = (messages: ProductMessages) =>
  name(messages)
    .transform((value) => value || null)
    .nullable();

// One bread or size. Without an id it's a new one
const choiceFields = (messages: ProductMessages) => ({
  id: categoryIdSchema.optional(),
  nameAr: name(messages).min(1, messages.choiceNameRequired),
  nameEn: otherName(messages),
  // The full price of this choice, not something added to another price
  price: priceText,
  isAvailable: z.boolean(),
});

const checkChoices =
  (messages: ProductMessages = {}, savedPrices?: Map<string, string | null>) =>
  (choices: { id?: string; nameAr: string; price?: string | null }[], context: z.RefinementCtx) => {
    const names = choices.map(({ nameAr }) => nameAr);
    choices.forEach(({ id, nameAr, price }, index) => {
      const addIssue = (field: string, message?: string) =>
        context.addIssue({ code: "custom", path: [index, field], message });
      if (nameAr && names.indexOf(nameAr) !== index) addIssue("nameAr", messages.choiceNameRepeated);
      if (!isPrice(price, id && savedPrices?.get(id))) addIssue("price", messages.invalidPrice);
    });
  };

// The most add-ons one product can have
export const maxExtras = 100;

const idList = z
  .array(categoryIdSchema)
  .max(maxExtras)
  .refine((ids) => new Set(ids).size === ids.length);

// The saved image and prices may be from before today's rules. Keeping them must not block the other fields.
// Only the form passes them, the API never takes a price it wouldn't accept as a new one
export function buildProductSchema(
  messages: ProductMessages = {},
  savedImage?: string | null,
  savedPrice?: string | null,
  savedChoices: { id: string; price: string | null }[] = [],
) {
  const description = text(messages, 1000)
    .regex(/^(?:[\n\r\t]|\P{Cc})*$/u, messages.invalidText)
    .transform((value) => value || null)
    .nullable();

  // Unknown keys like sku, slug, status or priceVerified are dropped
  return z.object({
    nameAr: name(messages).min(1, messages.nameArRequired),
    nameEn: otherName(messages),
    descriptionAr: description,
    descriptionEn: description,
    imageUrl: text(messages, 500)
      .refine(
        (value) => !value || value === savedImage || isProductImage(value),
        messages.invalidImage,
      )
      .transform((value) => value || null)
      .nullable(),
    categoryId: z.string(messages.categoryRequired).min(1, messages.categoryRequired).pipe(categoryIdSchema),
    kind: z.enum(productKinds),
    basePrice: priceText.refine((value) => isPrice(value, savedPrice), messages.invalidPrice),
    isAvailable: z.boolean(),
    isFeatured: z.boolean(),
    // The place in its category, 1 is the first
    displayOrder: z.number(messages.invalidOrder).int(messages.invalidOrder).min(1, messages.invalidOrder).max(maxInt, messages.invalidOrder),
    // In the order the customer sees them
    variants: z
      .array(z.object(choiceFields(messages)))
      .max(maxChoices)
      .superRefine(checkChoices(messages, new Map(savedChoices.map(({ id, price }) => [id, price])))),
    extraIds: idList,
  });
}

const productSchema = buildProductSchema();

// The API's own choices. A price or an English name that isn't sent stays as it is
const sentChoice = z.object({
  ...choiceFields({}),
  nameEn: otherName({}).optional(),
  price: priceText.optional(),
});
const sentChoices = z.array(sentChoice).max(maxChoices).superRefine(checkChoices());

// The exact price the admin saw when they pressed publish. Only the publish requests take it.
// It can have piasters, for a price saved before the whole pounds rule
const confirmedPrice = z
  .string()
  .regex(/^\d{1,10}(\.\d{1,2})?$/)
  .optional();
const confirmedChoices = z
  .array(sentChoice.extend({ confirmedPrice }))
  .max(maxChoices)
  .superRefine(checkChoices());

// The fields nobody has to fill in for a draft
export const newProductSchema = productSchema.extend({
  nameEn: productSchema.shape.nameEn.default(null),
  descriptionAr: productSchema.shape.descriptionAr.default(null),
  descriptionEn: productSchema.shape.descriptionEn.default(null),
  imageUrl: productSchema.shape.imageUrl.default(null),
  basePrice: productSchema.shape.basePrice.default(null),
  isAvailable: productSchema.shape.isAvailable.default(false),
  isFeatured: productSchema.shape.isFeatured.default(false),
  displayOrder: productSchema.shape.displayOrder.default(1),
  variants: sentChoices.default([]),
  extraIds: idList.default([]),
});

// Saves and publishes in one step
export const newPublishedProductSchema = newProductSchema.extend({
  confirmedPrice,
  variants: confirmedChoices.default([]),
});

// From the copy the admin opened, so an old copy can't replace newer changes
export const productVersionSchema = categoryChangesSchema.pick({ updatedAt: true });

// A field that isn't sent stays as it is
const sentChanges = productSchema.partial().extend({
  // Every choice that stays. The archived ones are named apart, so a forgotten one isn't lost by mistake
  variants: sentChoices.optional(),
  archivedVariantIds: idList.optional(),
});
export const productChangesSchema = sentChanges.extend(productVersionSchema.shape);

// Without "product" it publishes what is already saved
export const productPublishSchema = productVersionSchema.extend({
  product: sentChanges.extend({ confirmedPrice, variants: confirmedChoices.optional() }).optional(),
});

// The product whose form is open links the add-on itself, or its form would be out of date
export const linkAllSchema = z.object({ exceptId: categoryIdSchema.optional() });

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
export type NewProduct = z.output<typeof newPublishedProductSchema>;
export type ProductChanges = NonNullable<z.output<typeof productPublishSchema>["product"]>;
export type SentChoice = z.output<typeof confirmedChoices>[number];
export type AdminProductsQuery = z.output<typeof adminProductsQuerySchema>;
