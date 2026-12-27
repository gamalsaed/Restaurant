"use client";

import { useEffect } from "react";
import { refreshProducts } from "@/app/[locale]/(customer)/products/_actions/product.actions";
import type { DiscountTimerProps } from "@/app/[locale]/(customer)/products/_types/product.types";

// The browser can't wait longer than this (about 24 days)
const longestWait = 2 ** 31 - 1;

// Updates the prices when a discount starts or ends, so the customer doesn't have to refresh
export function DiscountTimer({ nextChange }: DiscountTimerProps) {
  useEffect(() => {
    if (nextChange === null) return;

    // One extra second in case the customer's clock is a bit ahead
    const wait = Math.max(nextChange - Date.now(), 0) + 1000;
    if (wait > longestWait) return;

    const timer = setTimeout(refreshProducts, wait);
    return () => clearTimeout(timer);
  }, [nextChange]);

  return null;
}
