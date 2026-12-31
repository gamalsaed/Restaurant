import {
  applyDiscount,
  getDiscountStatus,
} from "@/app/[locale]/(customer)/products/_utils/product.utils";
import type { ComboComponent, ComponentProblem } from "../_types/admin-products.types";

// The category combos live in. The home page shows it on its own
export const combosSlug = "combos";

export const minComboUnits = 2;
export const maxComboLines = 20;
export const maxComboQuantity = 99;

export const getComboUnits = (items: { quantity: number }[]) =>
  items.reduce((sum, { quantity }) => sum + quantity, 0);

export const isSameComponent = (
  a: Pick<ComboComponent, "productId" | "variantId">,
  b: Pick<ComboComponent, "productId" | "variantId">,
) => a.productId === b.productId && a.variantId === b.variantId;

// A Decimal on the server, text in the browser
type Price = { toString(): string } | null;

// What both the server and the admin pages know about a product
export type ComponentProduct = {
  status: string;
  isAvailable: boolean;
  isCombo: boolean;
  pricingType: string;
  basePrice: Price;
  priceVerified: boolean;
  category: { isActive: boolean };
  // Without the archived ones
  variants: { id: string; price: Price; priceVerified: boolean; isAvailable: boolean }[];
  discountPercent: number | null;
  discountStartsAt: Date | string | null;
  discountEndsAt: Date | string | null;
};

const getOffer = ({ pricingType, variants, basePrice, priceVerified }: ComponentProduct, variantId: string | null) =>
  pricingType === "VARIANT"
    ? variants.find(({ id }) => id === variantId)
    : { price: basePrice, priceVerified, isAvailable: true };

// The one rule for what a combo can have, and what stops it when it goes away. Null means it's fine
export function getComponentProblem(
  product: ComponentProduct,
  variantId: string | null,
): ComponentProblem | null {
  if (product.isCombo || product.pricingType === "WEIGHT") return "NOT_ALLOWED";
  if (product.status !== "PUBLISHED") return product.status === "ARCHIVED" ? "ARCHIVED" : "NOT_PUBLISHED";
  const offer = getOffer(product, variantId);
  if (!offer || (product.pricingType !== "VARIANT" && variantId)) return "CHOICE_GONE";
  if (!product.isAvailable) return "UNAVAILABLE";
  if (!product.category.isActive) return "CATEGORY_OFF";
  if (!offer.isAvailable) return "CHOICE_UNAVAILABLE";
  return offer.priceVerified && Number(offer.price) > 0 ? null : "NO_PRICE";
}

const toDate = (date: Date | string | null) => (date ? new Date(date) : null);

// What one of it costs alone now, with its own discount if that is on. Null when nobody knows
export function getCurrentPrice(product: ComponentProduct, variantId: string | null, now: number) {
  const price = Number(getOffer(product, variantId)?.price ?? 0);
  if (!(price > 0)) return null;
  const status = getDiscountStatus(toDate(product.discountStartsAt), toDate(product.discountEndsAt), now);
  return applyDiscount(price, status === "ACTIVE" ? product.discountPercent : null);
}

// What the items cost one by one. Null if one of the prices is unknown
export function getComboTotal(items: { price: number | null; quantity: number }[]) {
  let total = 0;
  for (const { price, quantity } of items) {
    if (price === null) return null;
    total += price * quantity;
  }
  return total;
}
