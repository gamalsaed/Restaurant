import type { NewCartItem } from "@/app/[locale]/(customer)/cart/_types/cart.types";
import { checkoutItemSchema } from "../_schemas/checkout.schema";
import type { CheckoutProduct } from "../_types/checkout.types";
import type { ReorderItems, ReorderPriceChange, SavedOrderItem } from "../_types/reorder.types";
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

// The item's total today, or null when it can't be ordered. The same checks as checkout,
// so nothing gets into the cart that it would refuse
function getLineTotal(item: NewCartItem, products: CheckoutProduct[], now: number) {
  if (!checkoutItemSchema.safeParse(item).success) return null;
  try {
    return priceCheckout([item], products, 0, now).items[0].lineTotal;
  } catch (error) {
    if (error instanceof CheckoutError) return null;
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
  const priceChanges: ReorderPriceChange[] = [];
  for (const saved of savedItems) {
    const name = { nameAr: saved.productNameAr, nameEn: saved.productNameEn };
    const item = toCartItem(saved, products);
    const currentTotal = item && getLineTotal(item, products, now);
    if (!item || !currentTotal) {
      result.unavailable.push(name);
      continue;
    }

    // Both are text with two decimals, so no rounding gets in the way
    const previousTotal = saved.lineTotal.toFixed(2);
    if (previousTotal !== currentTotal) {
      const { variantNameAr, variantNameEn, weightGrams, quantity } = saved;
      priceChanges.push({
        ...name,
        variantNameAr,
        variantNameEn,
        weightGrams,
        quantity,
        itemIndex: result.items.length,
        previousTotal,
        currentTotal,
      });
    }
    result.items.push(item);
  }
  return priceChanges.length > 0 ? { ...result, priceChanges } : result;
}
