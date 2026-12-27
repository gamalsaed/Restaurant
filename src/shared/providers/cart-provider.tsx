"use client";

import { createContext, useEffect, useState } from "react";
import type {
  CartContextValue,
  CartItem,
  CartProviderProps,
  NewCartItem,
} from "@/app/[locale]/(customer)/cart/_types/cart.types";
import {
  addToCart,
  changeQuantity,
  getCartCount,
  removeFromCart,
} from "@/app/[locale]/(customer)/cart/_utils/cart.utils";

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
    setItems((items) => changeQuantity(items, id, quantity));
  }

  function removeItem(id: string) {
    setItems((items) => removeFromCart(items, id));
  }

  // Starts from the latest items, so "order again" can add many in a row
  function addItem(newItem: NewCartItem, editedId?: string) {
    setItems((items) => addToCart(items, newItem, editedId));
  }

  return (
    <CartContext
      value={{ items, count: getCartCount(items), isLoaded, addItem, setQuantity, removeItem }}
    >
      {children}
    </CartContext>
  );
}
