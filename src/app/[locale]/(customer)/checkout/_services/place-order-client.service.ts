import type { CheckoutInput } from "@/shared/_schemas/checkout.schema";
import type { PlacedOrder } from "@/shared/_types/place-order.types";
import { placeOrderErrorSchema, placeOrderResponseSchema } from "../_schema/place-order.schema";
import { isRefusal, PlaceOrderError } from "../_utils/place-order.utils";

// Runs in the browser. The service that saves the order is server only

const timeout = 30_000;

async function getError(response: Response) {
  if (response.status === 401) return new PlaceOrderError("signedOut");
  if (response.status === 403) return new PlaceOrderError("notAllowed");
  if (response.status === 400 || response.status === 415) return new PlaceOrderError("invalid");

  // A proxy can answer with a page instead of JSON
  const { data } = placeOrderErrorSchema.safeParse(await response.json().catch(() => null));
  const code = data?.code;
  if (
    response.status === 409 &&
    (code === "ORDER_NOT_SAVED" ||
      code === "DELIVERY_FEE_CHANGED" ||
      code === "DELIVERY_ADDRESS_CHANGED" ||
      code === "ORDER_PRICE_CHANGED" ||
      code === "COUPON_DISCOUNT_CHANGED")
  ) {
    return new PlaceOrderError(code);
  }
  // Our own codes only, so a page from a proxy never counts as a refusal
  if ([404, 422, 429, 500, 503].includes(response.status) && data && isRefusal(data.code)) {
    return new PlaceOrderError(data.code, data);
  }
  return new PlaceOrderError("failed");
}

export async function sendOrder(
  body: CheckoutInput & {
    submissionKey: string;
    expectedDeliveryFee?: string;
    expectedAddressVersion?: string;
    expectedSubtotal?: string;
    expectedLineTotals?: string[];
    couponCode?: string;
    expectedDiscount?: string;
  },
): Promise<PlacedOrder> {
  const response = await fetch("/api/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeout),
  }).catch(() => {
    throw new PlaceOrderError("noAnswer");
  });
  if (!response.ok) throw await getError(response);

  // The connection can also drop in the middle of the answer
  const result = placeOrderResponseSchema.safeParse(await response.json().catch(() => null));
  if (!result.success) throw new PlaceOrderError("noAnswer");
  return result.data.data;
}
