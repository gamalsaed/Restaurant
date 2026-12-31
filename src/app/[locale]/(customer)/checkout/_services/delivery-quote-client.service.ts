import { deliveryQuoteResponseSchema } from "@/features/delivery-pricing/_schemas/delivery-quote.schema";
import { placeOrderErrorSchema } from "../_schema/place-order.schema";
import { isRefusal, PlaceOrderError } from "../_utils/place-order.utils";

// Runs in the browser. A failure uses the same codes and messages as placing the order

// The server gives up on the router long before this
const timeout = 20_000;

async function getError(response: Response) {
  if (response.status === 401) return new PlaceOrderError("signedOut");
  if (response.status === 403) return new PlaceOrderError("notAllowed");

  const { data } = placeOrderErrorSchema.safeParse(await response.json().catch(() => null));
  return new PlaceOrderError(data && isRefusal(data.code) ? data.code : "quoteFailed");
}

export async function fetchDeliveryQuote(addressId: string, signal: AbortSignal) {
  // Older browsers can't join two signals, they keep the one that cancels
  const response = await fetch("/api/checkout/delivery-quote", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ addressId }),
    signal: "any" in AbortSignal ? AbortSignal.any([signal, AbortSignal.timeout(timeout)]) : signal,
  }).catch((error) => {
    // Cancelled because another address was picked, that is not a failure
    if (signal.aborted) throw error;
    throw new PlaceOrderError("quoteFailed");
  });
  if (!response.ok) throw await getError(response);

  const result = deliveryQuoteResponseSchema.safeParse(await response.json().catch(() => null));
  // Never show the fee of another address
  if (!result.success || result.data.data.addressId !== addressId) {
    throw new PlaceOrderError("quoteFailed");
  }
  return result.data.data;
}
