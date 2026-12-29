import type { NewCartItem } from "@/app/[locale]/(customer)/cart/_types/cart.types";
import type { CheckoutProduct } from "../_types/checkout.types";
import type { ReorderItems, SavedOrderItem } from "../_types/reorder.types";
import { priceCheckout } from "./checkout-pricing.utils";
import { CheckoutError } from "./service-error.utils";

// Only the saved database ids count. Names can change or repeat, so they are never used to find a product
function toCartItem(item: SavedOrderItem, products: CheckoutProduct[]): NewCartItem | null {
  const product = products.find(({ productId }) => productId !== null && productId === item.productId);
  if (!product) return null;

  const variant = product.variants.find(
    ({ variantId }) => variantId !== null && variantId === item.variantId,
  );
  // The name stays on the order after the choice itself is deleted
  if (!variant && (item.variantId || item.variantNameAr)) return null;

  const extras = item.extras.map(({ extraProductId, quantityPerItem }) =>
    // The cart can only hold one of each extra
    quantityPerItem === 1
      ? product.extras.find(({ productId }) => productId !== null && productId === extraProductId)
      : undefined,
  );
  const extraSlugs = extras.flatMap((extra) => (extra ? [extra.slug] : []));
  if (extraSlugs.length !== extras.length) return null;

  return {
    productSlug: product.slug,
    variantId: variant?.id ?? null,
    weightGrams: item.weightGrams,
    customerNotes: item.customerNotes,
    quantity: item.quantity,
    extraSlugs,
  };
}

// The same check as checkout, so nothing gets into the cart that can't be ordered
function canOrder(item: NewCartItem, products: CheckoutProduct[], now: number) {
  try {
    priceCheckout([item], products, 0, now);
    return true;
  } catch (error) {
    if (error instanceof CheckoutError) return false;
    throw error;
  }
}

// An item that can't be made exactly as it was is left out, not changed
export function getReorderItems(
  savedItems: SavedOrderItem[],
  products: CheckoutProduct[],
  now: number,
): ReorderItems {
  const result: ReorderItems = { items: [], unavailable: [] };
  for (const saved of savedItems) {
    const item = toCartItem(saved, products);
    if (item && canOrder(item, products, now)) result.items.push(item);
    else result.unavailable.push({ nameAr: saved.productNameAr, nameEn: saved.productNameEn });
  }
  return result;
}
