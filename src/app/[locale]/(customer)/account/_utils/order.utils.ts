import type { NewCartItem } from "@/app/[locale]/(customer)/cart/_types/cart.types";
import type { OrderItem } from "../orders/_types/order.types";

// "Order again" adds the same choices to the cart, the prices come from the menu
export function toCartItems(items: OrderItem[]): NewCartItem[] {
  return items.map(({ productSlug, variantId, weightGrams, customerNotes, quantity, extras }) => ({
    productSlug,
    variantId,
    weightGrams,
    customerNotes,
    quantity,
    extraSlugs: extras.map(({ slug }) => slug),
  }));
}
