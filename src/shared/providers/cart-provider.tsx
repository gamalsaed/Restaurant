"use client";

import { createContext, useEffect, useState } from "react";
import type {
  CartContextValue,
  CartItem,
  CartProviderProps,
  NewCartItem,
} from "@/app/[locale]/(customer)/cart/_types/cart.types";

export const CartContext = createContext({} as CartContextValue);

export function CartProvider({ children }: CartProviderProps) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);

  // The server can't see localStorage, so read it after the page opens
  useEffect(() => {
    const saved = localStorage.getItem("cart");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- runs once, when the page opens
    if (saved) setItems(JSON.parse(saved));
    setIsLoaded(true);
  }, []);

  function save(newItems: CartItem[]) {
    setItems(newItems);
    localStorage.setItem("cart", JSON.stringify(newItems));
  }

  function setQuantity(id: string, quantity: number) {
    save(items.map((item) => (item.id === id ? { ...item, quantity } : item)));
  }

  function removeItem(id: string) {
    save(items.filter((item) => item.id !== id));
  }

  function addItem(newItem: NewCartItem, editedId?: string) {
    const extraSlugs = [...newItem.extraSlugs].sort();
    const customerNotes = newItem.customerNotes?.trim() || null;
    const id = JSON.stringify([
      newItem.productSlug,
      newItem.variantId,
      newItem.weightGrams,
      extraSlugs,
      customerNotes,
    ]);

    const cartItem = { ...newItem, id, extraSlugs, customerNotes };

    const existing = items.find((item) => item.id === id && id !== editedId);
    if (existing) {
      // Same choices are already in the cart, so only the quantity grows
      const quantity = existing.quantity + newItem.quantity;
      save(
        items
          .filter((item) => item.id !== editedId)
          .map((item) => (item.id === id ? { ...item, quantity } : item)),
      );
    } else if (editedId) {
      save(items.map((item) => (item.id === editedId ? cartItem : item)));
    } else {
      save([...items, cartItem]);
    }
  }

  const count = items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <CartContext
      value={{ items, count, isLoaded, addItem, setQuantity, removeItem }}
    >
      {children}
    </CartContext>
  );
}
