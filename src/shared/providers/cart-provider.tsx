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

  // The server can't see localStorage, so read it after the page opens
  useEffect(() => {
    const saved = localStorage.getItem("cart");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- runs once, when the page opens
    if (saved) setItems(JSON.parse(saved));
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

  function addItem(newItem: NewCartItem) {
    const extraSlugs = [...newItem.extraSlugs].sort();
    const customerNotes = newItem.customerNotes?.trim() || null;
    const id = JSON.stringify([
      newItem.productSlug,
      newItem.variantId,
      newItem.weightGrams,
      extraSlugs,
      customerNotes,
    ]);

    const existing = items.find((item) => item.id === id);
    if (existing) {
      setQuantity(id, existing.quantity + newItem.quantity);
    } else {
      save([...items, { ...newItem, id, extraSlugs, customerNotes }]);
    }
  }

  const count = items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <CartContext value={{ items, count, addItem, setQuantity, removeItem }}>
      {children}
    </CartContext>
  );
}
