import type { CartItem, NewCartItem } from "@/app/[locale]/(customer)/cart/_types/cart.types";
import { addToCart } from "@/app/[locale]/(customer)/cart/_utils/cart.utils";
import { maxCartItems, maxItemQuantity } from "@/shared/_schemas/checkout.schema";

// The places of the items that fit in the cart, with the cart's own merging.
// A quantity is never cut down to make an item fit
export function findFittingItems(cart: CartItem[], items: NewCartItem[]) {
  let next = cart;
  return items.flatMap((item, index) => {
    const result = addToCart(next, item);
    // The new line, or the one that grew
    const line = result.find((line) => !next.includes(line));
    const isLineTooMany = result.length > next.length && result.length > maxCartItems;
    if (!line || line.quantity > maxItemQuantity || isLineTooMany) return [];

    next = result;
    return [index];
  });
}
