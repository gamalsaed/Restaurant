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

  useEffect(() => {
    if (isLoaded) localStorage.setItem("cart", JSON.stringify(items));
  }, [items, isLoaded]);

  function setQuantity(id: string, quantity: number) {
    setItems((items) =>
      items.map((item) => (item.id === id ? { ...item, quantity } : item)),
    );
  }

  function removeItem(id: string) {
    setItems((items) => items.filter((item) => item.id !== id));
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

    // Starts from the latest items, so "order again" can add many in a row
    setItems((items) => {
      const existing = items.find((item) => item.id === id && id !== editedId);
      if (existing) {
        // Same choices are already in the cart, so only the quantity grows
        const quantity = existing.quantity + newItem.quantity;
        return items
          .filter((item) => item.id !== editedId)
          .map((item) => (item.id === id ? { ...item, quantity } : item));
      }
      if (editedId) {
        return items.map((item) => (item.id === editedId ? cartItem : item));
      }
      return [...items, cartItem];
    });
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
