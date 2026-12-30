import type { DiscountedProduct } from "@/app/[locale]/(customer)/products/_types/product.types";
import { applyDiscount, supportedWeights } from "@/app/[locale]/(customer)/products/_utils/product.utils";
import type { CartItem, CartLine, NewCartItem } from "../_types/cart.types";

// Same formula as lineTotal in the OrderItem table, for one piece.
// The product page uses it too, so both always show the same price
export function getUnitPrice(
  product: DiscountedProduct,
  variantId: string | null,
  weightGrams: number | null,
  extraSlugs: string[],
) {
  // A bread or size has its own price, everything else uses the product price
  const { price, priceVerified } =
    product.pricingType === "VARIANT"
      ? (product.variants.find((variant) => variant.id === variantId) ?? {
          price: null,
          priceVerified: false,
        })
      : { price: product.basePrice, priceVerified: product.priceVerified };
  if (!priceVerified || price === null) return null;

  const finalPrice = applyDiscount(price, product.discountPercent);
  const extrasPrice = product.extras
    .filter((extra) => extraSlugs.includes(extra.slug))
    .reduce((sum, extra) => sum + extra.price, 0);

  return (
    (weightGrams === null ? finalPrice : (finalPrice * weightGrams) / 1000) + extrasPrice
  );
}

// The menu can change after something went into the cart. An item that doesn't fit it any more
// is left out, never priced as something close to it
function isStillOffered({ variantId, weightGrams, extraSlugs }: CartItem, product: DiscountedProduct) {
  const isChoiceOffered =
    product.pricingType === "VARIANT"
      ? product.variants.some((variant) => variant.id === variantId && variant.isAvailable)
      : variantId === null;
  const isWeightSold =
    product.pricingType === "WEIGHT"
      ? supportedWeights.some((grams) => grams === weightGrams)
      : weightGrams === null;
  const areExtrasOffered = extraSlugs.every((slug) =>
    product.extras.some((extra) => extra.slug === slug),
  );
  return isChoiceOffered && isWeightSold && areExtrasOffered;
}

// The cart only saves the choices, so get the name and price from the menu
export function getCartLines(items: CartItem[], products: DiscountedProduct[]): CartLine[] {
  return items.flatMap((item) => {
    const product = products.find(({ slug }) => slug === item.productSlug);
    if (!product || !isStillOffered(item, product)) return [];

    const { variantId, weightGrams, extraSlugs } = item;
    const unitPrice = getUnitPrice(product, variantId, weightGrams, extraSlugs);
    return unitPrice === null ? [] : [{ item, product, unitPrice }];
  });
}

// What the customer added but can't order now: its category was turned off, or the product or its price is gone.
// It stays saved, and comes back by itself with the product
export function getUnavailableItems(items: CartItem[], lines: CartLine[]) {
  return items.filter((item) => !lines.some((line) => line.item === item));
}

export function getCartTotal(lines: CartLine[]) {
  return lines.reduce((sum, { item, unitPrice }) => sum + unitPrice * item.quantity, 0);
}

export function getCartCount(items: CartItem[]) {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

export function changeQuantity(items: CartItem[], id: string, quantity: number) {
  return items.map((item) => (item.id === id ? { ...item, quantity } : item));
}

export function removeFromCart(items: CartItem[], id: string) {
  return items.filter((item) => item.id !== id);
}

// Keeps what is left when the cart has more of an item than the quantity taken away
export function subtractFromCart(items: CartItem[], removed: CartItem[]) {
  return items.flatMap((item) => {
    const quantity = item.quantity - (removed.find(({ id }) => id === item.id)?.quantity ?? 0);
    return quantity > 0 ? [{ ...item, quantity }] : [];
  });
}

// Pass editedId to replace that item instead of adding a new one
export function addToCart(items: CartItem[], newItem: NewCartItem, editedId?: string): CartItem[] {
  const extraSlugs = [...newItem.extraSlugs].sort();
  const customerNotes = newItem.customerNotes?.trim() || null;
  const id = JSON.stringify([
    newItem.productSlug,
    newItem.variantId,
    newItem.weightGrams,
    extraSlugs,
    customerNotes,
  ]);

  const existing = items.find((item) => item.id === id && id !== editedId);
  if (existing) {
    // Same choices are already in the cart, so only the quantity grows
    const quantity = existing.quantity + newItem.quantity;
    return changeQuantity(items.filter((item) => item.id !== editedId), id, quantity);
  }

  const cartItem = { ...newItem, id, extraSlugs, customerNotes };
  if (editedId) return items.map((item) => (item.id === editedId ? cartItem : item));
  return [...items, cartItem];
}

// A short name for an item in links, because its place in the cart changes and its id has the notes
export function getItemKey({ id }: CartItem) {
  let hash = 0;
  for (const letter of id) hash = (hash * 31 + letter.codePointAt(0)!) | 0;
  return (hash >>> 0).toString(36);
}

// Nothing when the item was removed or changed since the link was made
export function findEditedItem(items: CartItem[], productSlug: string, key: string | null) {
  return items.find((item) => item.productSlug === productSlug && getItemKey(item) === key);
}
