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

function readCart(): CartItem[] {
  return JSON.parse(localStorage.getItem("cart") ?? "[]");
}

export function CartProvider({ children }: CartProviderProps) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);

  // The server can't see localStorage, so read it after the page opens
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- runs once, when the page opens
    setItems(readCart());
    setIsLoaded(true);

    // The browser sends this only when another tab changes the cart
    function showOtherTabChange(event: StorageEvent) {
      // The key is null when everything saved was cleared
      if (event.key === "cart" || event.key === null) setItems(readCart());
    }

    window.addEventListener("storage", showOtherTabChange);
    return () => window.removeEventListener("storage", showOtherTabChange);
  }, []);

  // Starts from the saved cart, not from what this tab shows, so two tabs don't erase each other.
  // It also lets "order again" add many in a row
  function updateCart(change: (items: CartItem[]) => CartItem[]) {
    const items = change(readCart());
    localStorage.setItem("cart", JSON.stringify(items));
    setItems(items);
  }

  function setQuantity(id: string, quantity: number) {
    updateCart((items) => changeQuantity(items, id, quantity));
  }

  function removeItem(id: string) {
    updateCart((items) => removeFromCart(items, id));
  }

  function addItem(newItem: NewCartItem, editedId?: string) {
    updateCart((items) => addToCart(items, newItem, editedId));
  }

  return (
    <CartContext
      value={{ items, count: getCartCount(items), isLoaded, addItem, setQuantity, removeItem }}
    >
      {children}
    </CartContext>
  );
}
