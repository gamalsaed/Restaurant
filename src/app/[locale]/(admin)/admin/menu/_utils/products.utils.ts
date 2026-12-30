import { createParser, createSerializer, type inferParserType } from "nuqs/server";
import type { z } from "zod";
import { adminProductsQuerySchema, type AdminProductsQuery } from "@/shared/_schemas/admin-products.schema";
import type { AdminProduct, ProductConflictCode } from "@/shared/_types/admin-products.types";

const { shape } = adminProductsQuerySchema;

// The URL follows the API's own rules. A bad value counts as missing
const parseWith = <T extends string | number>(schema: z.ZodType<T | undefined>) =>
  createParser<T>({
    parse: (value) => schema.safeParse(value).data ?? null,
    serialize: String,
  });

export const productsUrlParsers = {
  page: parseWith(shape.page).withDefault(1),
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
    categoryId: url.categoryId ?? undefined,
    availability: url.availability ?? undefined,
  };
  // The page can be a real number but too far for the API
  return adminProductsQuerySchema.safeParse(query).data ?? adminProductsQuerySchema.parse({ ...query, page: "1" });
}

// What the list says about the price. Null range: nobody knows it yet, which is not the same as zero
export function getPriceSummary({ pricingType, basePrice, priceVerified, variants }: AdminProduct) {
  const prices =
    pricingType === "VARIANT" ? variants : [{ price: basePrice, priceVerified }];
  const known = prices.flatMap(({ price }) => (price === null ? [] : [Number(price)]));
  return {
    isVerified: prices.length > 0 && prices.every(({ price, priceVerified }) => price !== null && priceVerified),
    range: known.length > 0 ? { min: Math.min(...known), max: Math.max(...known) } : null,
  };
}

// Picks the message for a failed request, from Admin.Products.Problems
export function getProblem(error: Error & { code?: ProductConflictCode }) {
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
