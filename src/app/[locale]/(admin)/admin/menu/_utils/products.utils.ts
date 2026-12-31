import { createParser, createSerializer, type inferParserType } from "nuqs/server";
import type { z } from "zod";
import {
  adminProductsQuerySchema,
  type AdminProductsQuery,
  hasOwnPrice,
  type ProductData,
  type ProductInput,
} from "@/shared/_schemas/admin-products.schema";
import type { AdminProduct, AdminProductDetails } from "@/shared/_types/admin-products.types";
import { getComboUnits, minComboUnits } from "@/shared/_utils/combo.utils";
import type { ProductProblemCode, RequiredField } from "../_types/products.types";

const { shape } = adminProductsQuerySchema;

// The URL follows the API's own rules. A bad value counts as missing
const parseWith = <T extends string | number>(schema: z.ZodType<T | undefined>) =>
  createParser<T>({
    parse: (value) => schema.safeParse(value).data ?? null,
    serialize: String,
  });

export const productsUrlParsers = {
  page: parseWith(shape.page).withDefault(1),
  type: parseWith(shape.type),
  categoryId: parseWith(shape.categoryId),
  availability: parseWith(shape.availability),
};

export type ProductsUrlState = inferParserType<typeof productsUrlParsers>;

const addToUrl = createSerializer(productsUrlParsers);

// The product's page carries the list's filters, so "back" can open the same list
export const getProductsHref = (url: ProductsUrlState) => addToUrl("/admin/menu", url);
export const getProductHref = (id: string, url: Partial<ProductsUrlState> = {}) =>
  addToUrl(`/admin/menu/${encodeURIComponent(id)}`, url);

export const parseSearch = (input: string) => shape.search.safeParse(input).data;

export function toProductsQuery(url: ProductsUrlState, search?: string): AdminProductsQuery {
  const query = {
    search,
    page: String(url.page),
    type: url.type ?? undefined,
    categoryId: url.categoryId ?? undefined,
    availability: url.availability ?? undefined,
  };
  // The page can be a real number but too far for the API
  return adminProductsQuerySchema.safeParse(query).data ?? adminProductsQuerySchema.parse({ ...query, page: "1" });
}

// The prices a customer pays now: the choices on sale, or the product's own
export function getOffers({ pricingType, basePrice, priceVerified, variants }: AdminProduct) {
  if (pricingType !== "VARIANT") return [{ price: basePrice, priceVerified }];
  return variants.filter(({ isAvailable }) => isAvailable);
}

// What the list says about the price. Null range: nobody knows it yet, which is not the same as zero
export function getPriceSummary(product: AdminProduct) {
  const offers = getOffers(product);
  // With nothing on sale, the other choices still say something
  const prices = offers.length > 0 ? offers : product.variants;
  const known = prices.flatMap(({ price }) => (price === null ? [] : [Number(price)]));
  return {
    isVerified: prices.length > 0 && prices.every(({ price, priceVerified }) => price !== null && priceVerified),
    range: known.length > 0 ? { min: Math.min(...known), max: Math.max(...known) } : null,
  };
}

// ---------- The form ----------

export const isNewDiscountValid = (percent: number) => Number.isInteger(percent) && percent >= 1 && percent <= 99;

// comboCategoryId: for a new combo, its category is known already
export const getFormValues = (product?: AdminProductDetails, comboCategoryId?: string): ProductInput => ({
  nameAr: product?.nameAr ?? "",
  nameEn: product?.nameEn ?? "",
  descriptionAr: product?.descriptionAr ?? "",
  descriptionEn: product?.descriptionEn ?? "",
  imageUrl: product?.imageUrl ?? "",
  categoryId: product?.category.id ?? comboCategoryId ?? "",
  kind: product?.kind ?? (comboCategoryId ? "COMBO" : "SANDWICH"),
  basePrice: product?.basePrice ?? "",
  discountPercent: product?.discountPercent ?? null,
  clearDiscountDates: false,
  comboItems: product?.comboItems.map(({ productId, variantId, quantity }) => ({ productId, variantId, quantity })) ?? [],
  isAvailable: product?.isAvailable ?? true,
  isFeatured: product?.isFeatured ?? false,
  displayOrder: product?.displayOrder ?? 1,
  variants:
    product?.variants.map(({ id, nameAr, nameEn, price, isAvailable }) => ({
      id,
      nameAr,
      nameEn: nameEn ?? "",
      price: price ?? "",
      isAvailable,
    })) ?? [],
  extraIds: product?.extras.map(({ id }) => id) ?? [],
});

type ChoiceInput = ProductInput["variants"][number];

// "40" is the same price as the saved "40.00"
export const isSamePrice = (a?: string | null, b?: string | null) => (a && b ? Number(a) === Number(b) : !a && !b);

export const isBlankChoice = ({ id, nameAr, nameEn, price }: ChoiceInput) =>
  !id && !nameAr.trim() && !nameEn?.trim() && !price?.trim();

// Spaces, a new empty row and the type alone are not worth saving
export function hasInput(values: ProductInput, product?: AdminProductDetails, initial = getFormValues(product)) {
  const read = ({ kind, variants, ...rest }: ProductInput) =>
    JSON.stringify([product && kind, rest, variants.filter((choice) => !isBlankChoice(choice))], (_, value) =>
      typeof value === "string" ? value.trim() : value,
    );
  return read(values) !== read(initial);
}

const getSavedChoice = (id?: string, product?: AdminProduct) =>
  product?.variants.find((choice) => choice.id === id);

// What still stops the button. The server checks all of it again.
// On a published product only a new gap counts, so an old unknown price doesn't block a small edit
export function getRequired(
  values: ProductInput,
  invalid: PropertyKey[][],
  isCategoryActive: boolean,
  product?: AdminProductDetails,
): RequiredField[] {
  const isPublished = product?.status === "PUBLISHED";
  const required: RequiredField[] = [];
  const add = (field: PropertyKey, index?: number) => {
    if (!required.some((item) => item.field === field && item.index === index)) {
      required.push({ field: field as RequiredField["field"], index });
    }
  };

  if (!isPublished) {
    for (const [field, index, child] of invalid) {
      if (field !== "variants" || typeof index !== "number") add(field);
      else add(child === "price" ? "choicePrice" : "choiceName", index);
    }
    if (!isCategoryActive) add("categoryId");
  }

  if (values.kind === "COMBO") {
    const isTooSmall = (items: { quantity: number }[]) => !(getComboUnits(items) >= minComboUnits);
    if (isTooSmall(values.comboItems) && (!isPublished || !isTooSmall(product.comboItems))) add("comboItems");
  }
  if (hasOwnPrice(values.kind)) {
    if (!values.basePrice?.trim() && (!isPublished || product.basePrice)) add("basePrice");
    return required;
  }
  const onSale = values.variants.filter(({ isAvailable }) => isAvailable);
  const hadChoices = product?.variants.some(({ isAvailable }) => isAvailable);
  if (onSale.length === 0 && (!isPublished || (values.isAvailable && (hadChoices || !product.isAvailable)))) {
    add("choice");
  }
  values.variants.forEach(({ id, price, isAvailable }, index) => {
    const saved = getSavedChoice(id, product);
    const isOldGap = isPublished && saved?.isAvailable && !saved.price;
    if (isAvailable && !price?.trim() && !isOldGap) add("choicePrice", index);
  });
  return required;
}

// Marks the prices the admin stands behind with this save. Publishing covers everything on sale.
// On a published product it's only what changed now, never an old price nobody confirmed
export function confirmPrices(data: ProductData, product?: AdminProduct, isPublishing = false) {
  const isPublished = product?.status === "PUBLISHED";
  const confirm = (
    price: string | null,
    saved?: { price: string | null; priceVerified: boolean; isAvailable: boolean },
  ) => {
    const isOld = saved && isSamePrice(price, saved.price) && (saved.isAvailable || saved.priceVerified);
    if (!price || (isPublished ? isOld : !isPublishing)) return undefined;
    return price;
  };
  return {
    ...data,
    confirmedPrice: hasOwnPrice(data.kind)
      ? confirm(data.basePrice, product && { price: product.basePrice, priceVerified: product.priceVerified, isAvailable: true })
      : undefined,
    variants: data.variants.map((choice) => ({
      ...choice,
      confirmedPrice: choice.isAvailable ? confirm(choice.price, getSavedChoice(choice.id, product)) : undefined,
    })),
  };
}

// Only what changed. An old picture or price may break today's rules, so it isn't sent again
export function getChanges(
  {
    imageUrl,
    basePrice,
    variants,
    extraIds,
    displayOrder,
    discountPercent,
    clearDiscountDates,
    comboItems,
    ...data
  }: ReturnType<typeof confirmPrices>,
  product: AdminProductDetails,
) {
  const readItems = (items: { productId: string; variantId: string | null; quantity: number }[]) =>
    items.map(({ productId, variantId, quantity }) => [productId, variantId, quantity]).join("|");
  const choices = variants.map(({ price, ...choice }) => ({
    ...choice,
    ...(!(choice.id && isSamePrice(price, getSavedChoice(choice.id, product)?.price)) && { price }),
  }));
  const hasNewChoices =
    choices.length !== product.variants.length ||
    choices.some((choice, index) => {
      const saved = product.variants[index];
      return (
        choice.id !== saved.id ||
        choice.nameAr !== saved.nameAr ||
        choice.nameEn !== saved.nameEn ||
        choice.isAvailable !== saved.isAvailable ||
        choice.confirmedPrice ||
        "price" in choice
      );
    });
  const archivedVariantIds = product.variants
    .map(({ id }) => id)
    .filter((id) => !variants.some((choice) => choice.id === id));

  return {
    ...data,
    ...(imageUrl !== product.imageUrl && { imageUrl }),
    // It may have moved since the form was opened, so only a number the admin chose is sent
    ...((displayOrder !== product.displayOrder || data.categoryId !== product.category.id) && { displayOrder }),
    ...(!isSamePrice(basePrice, product.basePrice) && { basePrice }),
    ...((discountPercent !== product.discountPercent || clearDiscountDates) && {
      discountPercent,
      ...(clearDiscountDates && { clearDiscountDates }),
    }),
    ...(readItems(comboItems) !== readItems(product.comboItems) && { comboItems }),
    ...(hasNewChoices && { variants: choices, archivedVariantIds }),
    ...(extraIds.join() !== product.extras.map(({ id }) => id).join() && { extraIds }),
  };
}

export function moveItem<T>(items: T[], from: number, to: number) {
  const moved = [...items];
  moved.splice(to, 0, ...moved.splice(from, 1));
  return moved;
}

// Picks the message for a failed request, from Admin.Products.Problems
export function getProblem(error: Error & { code?: ProductProblemCode }) {
  if (error.code) return error.code;
  switch (error.cause) {
    case 400:
      return "invalid";
    case 401:
    case 403:
      return "noAccess";
    case 404:
      return "missing";
    default:
      return "unknown";
  }
}
