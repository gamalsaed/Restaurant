import type { ReactNode } from "react";
import type { OrderItem } from "@/generated/prisma/client";
import type { Product } from "@/app/[locale]/(customer)/products/_types/product.types";

// Same fields the order saves, so a cart item can become an OrderItem.
// No prices here, they come from the menu so they are never out of date
export type CartItem = Pick<
  OrderItem,
  "variantId" | "weightGrams" | "customerNotes" | "quantity"
> & {
  // Made from the choices, so the same choices always get the same id
  id: string;
  productSlug: string;
  extraSlugs: string[];
};

export type NewCartItem = Omit<CartItem, "id">;

export type CartContextValue = {
  items: CartItem[];
  // Every piece the cart page lists, the unavailable ones too
  count: number;
  // False until the saved cart is read, so the page doesn't show "empty" by mistake
  isLoaded: boolean;
  // Pass editedId to replace that item instead of adding a new one
  addItem: (item: NewCartItem, editedId?: string) => void;
  setQuantity: (id: string, quantity: number) => void;
  removeItem: (id: string) => void;
  // Takes away these quantities and keeps anything added since.
  // False when it can't tell if all of them are gone
  removeItems: (items: CartItem[]) => boolean;
  // Reads the saved cart again and returns it
  reloadCart: () => CartItem[];
};

export type CartContentProps = {
  products: Product[];
  // Not on the menu now, only for the names of unavailable items
  hiddenProducts: Product[];
};

// A cart item with what the menu knows about it
export type CartLine = {
  item: CartItem;
  product: Product;
  unitPrice: number;
};

export type CartItemCardProps = {
  item: CartItem;
  // Undefined when the product was removed for good
  product: Product | undefined;
  // Null when the item can't be ordered now
  unitPrice: number | null;
  // Opens "edit" over the cart page instead of going to the product page
  editsOnPage?: boolean;
};

export type CartSummaryProps = {
  lines: CartLine[];
  children: ReactNode;
};

export type CartBarProps = { products: Product[] };

export type CartSheetProps = {
  products: Product[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // "Continue shopping" only closes the cart, because the customer is still in the menu
  staysOnPage?: boolean;
};

export type CartProviderProps = {
  children: ReactNode;
};
