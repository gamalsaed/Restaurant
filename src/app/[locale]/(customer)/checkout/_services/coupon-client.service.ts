import type { CartItem } from "@/app/[locale]/(customer)/cart/_types/cart.types";
import { couponPreviewResponseSchema, placeOrderErrorSchema } from "../_schema/place-order.schema";
import { getOrderItems, isRefusal, PlaceOrderError } from "../_utils/place-order.utils";

// Runs in the browser. A failure uses the same codes and messages as placing the order

async function getError(response: Response) {
  if (response.status === 401) return new PlaceOrderError("signedOut");
  if (response.status === 403) return new PlaceOrderError("notAllowed");

  const { data } = placeOrderErrorSchema.safeParse(await response.json().catch(() => null));
  return data && isRefusal(data.code)
    ? new PlaceOrderError(data.code, data)
    : new PlaceOrderError("couponFailed");
}

export async function fetchCoupon(couponCode: string, items: CartItem[], signal: AbortSignal) {
  const response = await fetch("/api/checkout/coupon", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ couponCode, items: getOrderItems(items) }),
    signal,
  }).catch((error) => {
    // Cancelled because the cart or the code changed, that is not a failure
    if (signal.aborted) throw error;
    throw new PlaceOrderError("couponFailed");
  });
  if (!response.ok) throw await getError(response);

  const result = couponPreviewResponseSchema.safeParse(await response.json().catch(() => null));
  if (!result.success) throw new PlaceOrderError("couponFailed");
  return result.data.data;
}
