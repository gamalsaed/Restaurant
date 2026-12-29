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
  subtractFromCart,
} from "@/app/[locale]/(customer)/cart/_utils/cart.utils";

export const CartContext = createContext({} as CartContextValue);

function readCart(key = "cart"): CartItem[] {
  return JSON.parse(localStorage.getItem(key) ?? "[]");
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

  function reloadCart() {
    const items = readCart();
    setItems(items);
    return items;
  }

  function removeItems(removed: CartItem[]) {
    const saved = [...readCart(), ...readCart("unSignedUserCart")];
    // Checkout reads this copy when the cart is empty, so the items would come back from it
    if (localStorage.getItem("unSignedUserCart")) {
      const items = subtractFromCart(readCart("unSignedUserCart"), removed);
      localStorage.setItem("unSignedUserCart", JSON.stringify(items));
    }
    updateCart((items) => subtractFromCart(items, removed));

    // An item that is gone while others are left could be one of them, edited in another tab
    const isEmpty = subtractFromCart(saved, removed).length === 0;
    return isEmpty || removed.every(({ id }) => saved.some((item) => item.id === id));
  }

  return (
    <CartContext
      value={{
        items,
        count: getCartCount(items),
        isLoaded,
        addItem,
        setQuantity,
        removeItem,
        removeItems,
        reloadCart,
      }}
    >
      {children}
    </CartContext>
  );
}
