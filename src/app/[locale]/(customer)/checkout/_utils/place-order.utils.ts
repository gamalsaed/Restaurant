import type { CartItem } from "@/app/[locale]/(customer)/cart/_types/cart.types";
import type { CheckoutInput } from "@/shared/_schemas/checkout.schema";
import type { DeliveryProblem } from "@/shared/_types/delivery-zone.types";
import type { CheckoutErrorCode, OrderConflictCode } from "@/shared/_utils/service-error.utils";
import type { CheckoutSchemaType } from "../_schema/checkout.schema";
import { submissionSchema, type Submission } from "../_schema/place-order.schema";

type RefusalCode = CheckoutErrorCode | DeliveryProblem | "not-found";

// Where the customer can fix it. Null when it's on this page, or can only wait
const refusals: Record<RefusalCode, "/cart" | "/account/profile" | "/add-new-address" | null> = {
  "not-found": "/add-new-address",
  outside: "/add-new-address",
  ambiguous: "/add-new-address",
  unconfigured: null,
  RESTAURANT_NOT_CONFIGURED: null,
  RESTAURANT_CLOSED: null,
  MINIMUM_ORDER_NOT_REACHED: "/cart",
  EMPTY_CART: "/cart",
  CUSTOMER_INFO_INCOMPLETE: "/account/profile",
  CATALOG_NOT_READY: null,
  PRODUCT_NOT_FOUND: "/cart",
  PRODUCT_UNAVAILABLE: "/cart",
  PRODUCT_PRICE_UNVERIFIED: "/cart",
  INVALID_VARIANT: "/cart",
  VARIANT_UNAVAILABLE: "/cart",
  INVALID_WEIGHT: "/cart",
  INVALID_EXTRA: "/cart",
  INVALID_QUANTITY: "/cart",
  INVALID_CHECKOUT_TOTAL: "/cart",
};

export type PlaceOrderProblem =
  | RefusalCode
  | OrderConflictCode
  | "signedOut"
  | "notAllowed"
  | "invalid"
  | "failed"
  | "noAnswer"
  // The two below never reach the server
  | "cartChanged"
  | "unconfirmed";

export class PlaceOrderError extends Error {
  constructor(
    public readonly problem: PlaceOrderProblem,
    public readonly details: { itemIndex?: number; minimumOrderAmount?: string } = {},
  ) {
    super("Order was not placed");
    this.name = "PlaceOrderError";
  }
}

export const isRefusal = (problem: string): problem is RefusalCode =>
  Object.hasOwn(refusals, problem);

export const isAddressProblem = (problem: PlaceOrderProblem) =>
  isRefusal(problem) && refusals[problem] === "/add-new-address";

export function getRecoveryPage(problem: PlaceOrderProblem) {
  if (problem === "signedOut") return "/sign-in";
  return isRefusal(problem) ? refusals[problem] : null;
}

// Anything unexpected counts as "failed", which never says that the order wasn't saved
export const getProblem = (error: Error): PlaceOrderProblem =>
  error instanceof PlaceOrderError ? error.problem : "failed";

// True only when no order can exist with this key
export function isRefused(error: unknown, isRetry: boolean) {
  if (!(error instanceof PlaceOrderError)) return false;
  // The server looks for a saved order before it checks these
  if (isRefusal(error.problem)) return true;
  // But it checks these first, so after a retry they say nothing about the first try
  return !isRetry && ["signedOut", "notAllowed", "invalid"].includes(error.problem);
}

const clean = (value: string | null) => value?.trim() || null;

// Fields are picked one by one, so nothing else in the cart or the form can be sent
export function buildOrderRequest(values: CheckoutSchemaType, items: CartItem[]): CheckoutInput {
  return {
    addressId: values.addressId,
    buildingNumber: values.buildingNumber.trim(),
    floor: clean(values.floor),
    apartment: clean(values.apartment),
    landmark: clean(values.landmark),
    deliveryNotes: clean(values.deliveryNotes),
    items: items.map((item) => ({
      productSlug: item.productSlug,
      variantId: item.variantId,
      weightGrams: item.weightGrams,
      extraSlugs: item.extraSlugs,
      customerNotes: clean(item.customerNotes),
      quantity: item.quantity,
    })),
  };
}

// A hash, so the address and the notes are not saved in the browser.
// The place of an item in the cart doesn't make it a different order
export async function getFingerprint({ items, ...details }: CheckoutInput) {
  const text = JSON.stringify([details, items.map((item) => JSON.stringify(item)).sort()]);
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export const isSameCart = (first: CartItem[], second: CartItem[]) =>
  JSON.stringify(first) === JSON.stringify(second);

// localStorage and not sessionStorage, so the same cart open in two tabs sends the same key
const getStorageKey = (userId: string) => `checkout-submission:${userId}`;

export function readSubmission(userId: string) {
  try {
    const saved = localStorage.getItem(getStorageKey(userId));
    return submissionSchema.safeParse(JSON.parse(saved ?? "null")).data;
  } catch {
    return undefined;
  }
}

export function saveSubmission(userId: string, submission: Submission) {
  localStorage.setItem(getStorageKey(userId), JSON.stringify(submission));
}

// Only its own key, another tab could have started a new order
export function clearSubmission(userId: string, submissionKey: string) {
  if (readSubmission(userId)?.submissionKey === submissionKey) {
    localStorage.removeItem(getStorageKey(userId));
  }
}
