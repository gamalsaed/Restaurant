import type { ReactNode } from "react";
import type { OrderItem } from "../../../../../../generated/prisma/client";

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
  count: number;
  addItem: (item: NewCartItem) => void;
  setQuantity: (id: string, quantity: number) => void;
  removeItem: (id: string) => void;
};

export type CartProviderProps = {
  children: ReactNode;
};
