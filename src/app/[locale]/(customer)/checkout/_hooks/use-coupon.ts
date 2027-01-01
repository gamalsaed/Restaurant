import { skipToken, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { CartItem } from "@/app/[locale]/(customer)/cart/_types/cart.types";
import { fetchCoupon } from "../_services/coupon-client.service";
import type { CheckoutCoupon } from "../_types/checkout.types";

export const getCouponKey = (userId: string | undefined) => ["coupon", userId];

// What the code takes off this cart. Nothing is kept for the customer until the order is saved
export function useCoupon(
  userId: string | undefined,
  items: CartItem[],
  // The food as it's shown, so a new price asks again too
  subtotal: string,
  // False while something in the cart can't be ordered, because then nothing can be priced
  canAsk: boolean,
): CheckoutCoupon {
  // With its owner, or the next account in this browser would get the code
  const [applied, setApplied] = useState<{ userId: string | undefined; code: string }>();
  const code = applied && applied.userId === userId ? applied.code : undefined;

  const { data, error, isFetching, refetch } = useQuery({
    // Any change in the cart is a new question, so an old discount never shows next to a new total
    queryKey: [...getCouponKey(userId), code, subtotal, items],
    queryFn:
      userId && code && canAsk && items.length > 0
        ? ({ signal }) => fetchCoupon(code, items, signal)
        : skipToken,
    // Wrong codes are counted, so only the customer retries
    retry: false,
    refetchOnWindowFocus: (query) => query.state.status !== "error",
    // Offline should show the retry button, not load forever
    networkMode: "always",
  });

  return {
    code,
    // The discount only counts when the last answer was good
    discount: code && !error ? data?.discount : undefined,
    isLoading: isFetching && !data,
    error: code && !isFetching ? error : null,
    apply: (text) => setApplied({ userId, code: text.trim().toUpperCase() }),
    remove: () => setApplied(undefined),
    onRetry: () => void refetch(),
  };
}
