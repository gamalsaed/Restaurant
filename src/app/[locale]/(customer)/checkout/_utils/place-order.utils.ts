import type { CartItem } from "@/app/[locale]/(customer)/cart/_types/cart.types";
import type { CheckoutInput } from "@/shared/_schemas/checkout.schema";
import type { DeliveryProblem } from "@/shared/_types/delivery-zone.types";
import type { PlacedOrder } from "@/shared/_types/place-order.types";
import type {
  CheckoutErrorCode,
  DeliveryQuoteProblem,
  OrderConflictCode,
} from "@/shared/_utils/service-error.utils";
import type { CheckoutSchemaType } from "../_schema/checkout.schema";
import { submissionsSchema, type Submission } from "../_schema/place-order.schema";

type RefusalCode =
  | CheckoutErrorCode
  | DeliveryProblem
  | DeliveryQuoteProblem
  | "DELIVERY_FEE_CHANGED"
  | "DELIVERY_ADDRESS_CHANGED"
  | "ORDER_PRICE_CHANGED"
  | "COUPON_DISCOUNT_CHANGED"
  | "not-found";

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
  PRODUCT_NOT_FOUND: "/cart",
  PRODUCT_UNAVAILABLE: "/cart",
  PRODUCT_PRICE_UNVERIFIED: "/cart",
  INVALID_VARIANT: "/cart",
  VARIANT_UNAVAILABLE: "/cart",
  INVALID_WEIGHT: "/cart",
  INVALID_EXTRA: "/cart",
  INVALID_QUANTITY: "/cart",
  INVALID_CHECKOUT_TOTAL: "/cart",
  ACCOUNT_NOT_ACTIVE: null,
  NO_ROUTE: "/add-new-address",
  ADDRESS_LOCATION_INVALID: "/add-new-address",
  ROUTING_RATE_LIMITED: null,
  ROUTING_TIMEOUT: null,
  ROUTING_UNAVAILABLE: null,
  DELIVERY_PRICING_UNAVAILABLE: null,
  DELIVERY_FEE_CHANGED: null,
  DELIVERY_ADDRESS_CHANGED: null,
  ORDER_PRICE_CHANGED: null,
  COUPON_NOT_AVAILABLE: null,
  COUPON_ALREADY_USED: null,
  COUPON_MINIMUM_NOT_REACHED: "/cart",
  COUPON_NOT_APPLICABLE: null,
  COUPON_RATE_LIMITED: null,
  COUPON_DISCOUNT_CHANGED: null,
};

export type PlaceOrderProblem =
  | RefusalCode
  | OrderConflictCode
  | "signedOut"
  | "notAllowed"
  | "invalid"
  | "failed"
  | "noAnswer"
  // Only from asking for the delivery fee
  | "quoteFailed"
  // Only from asking what a coupon takes off
  | "couponFailed"
  // The ones below never reach the server
  | "noQuote"
  | "noCoupon"
  | "cartChanged"
  | "unconfirmed"
  | "tooManyUnconfirmed"
  | "unsupported";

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

export const isCouponProblem = (problem: PlaceOrderProblem) => problem.startsWith("COUPON_");

export function getRecoveryPage(problem: PlaceOrderProblem) {
  if (problem === "signedOut") return "/sign-in";
  return isRefusal(problem) ? refusals[problem] : null;
}

// Asking for the delivery fee again can help with these
export const isRetryableQuote = (problem: PlaceOrderProblem) =>
  [
    "quoteFailed",
    "ROUTING_TIMEOUT",
    "ROUTING_UNAVAILABLE",
    "ROUTING_RATE_LIMITED",
    // Only stays on screen when the newer address couldn't be loaded
    "DELIVERY_ADDRESS_CHANGED",
  ].includes(problem);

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

// The order ended without the food reaching the customer
export const isUnsuccessful = (status: PlacedOrder["status"]) =>
  status === "CANCELLED" || status === "REJECTED" || status === "FAILED_DELIVERY";

const clean = (value: string | null) => value?.trim() || null;

// Fields are picked one by one, so nothing else in the cart or the form can be sent
export const getOrderItems = (items: CartItem[]) =>
  items.map((item) => ({
    productSlug: item.productSlug,
    variantId: item.variantId,
    weightGrams: item.weightGrams,
    extraSlugs: item.extraSlugs,
    customerNotes: clean(item.customerNotes),
    quantity: item.quantity,
  }));

export function buildOrderRequest(values: CheckoutSchemaType, items: CartItem[]): CheckoutInput {
  return {
    addressId: values.addressId,
    buildingNumber: values.buildingNumber.trim(),
    floor: clean(values.floor),
    apartment: clean(values.apartment),
    landmark: clean(values.landmark),
    deliveryNotes: clean(values.deliveryNotes),
    items: getOrderItems(items),
  };
}

// A hash, so the address and the notes are not saved in the browser.
// The place of an item in the cart doesn't make it a different order
// Without a coupon it stays what it was before there were any, the empty field isn't written
export async function getFingerprint({ items, ...details }: CheckoutInput & { couponCode?: string }) {
  const text = JSON.stringify([details, items.map((item) => JSON.stringify(item)).sort()]);
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export const isSameCart = (first: CartItem[], second: CartItem[]) =>
  JSON.stringify(first) === JSON.stringify(second);

// Later than this, the same cart is more likely a new order than another try
const retryTime = 60 * 60 * 1000;
const maxSubmissions = 5;

const isRecent = ({ sentAt }: Submission) => Date.now() - sentAt < retryTime;

// localStorage and not sessionStorage, so the same cart open in two tabs sends the same key
const getStorageKey = (userId: string) => `checkout-submission:${userId}`;

function readSubmissions(userId: string): Submission[] {
  try {
    const saved = localStorage.getItem(getStorageKey(userId));
    return submissionsSchema.safeParse(JSON.parse(saved ?? "[]")).data ?? [];
  } catch {
    return [];
  }
}

function saveSubmissions(userId: string, submissions: Submission[]) {
  if (submissions.length === 0) localStorage.removeItem(getStorageKey(userId));
  else localStorage.setItem(getStorageKey(userId), JSON.stringify(submissions));
}

// Sent before and not answered yet, so it could already be an order
export const hasEarlierAttempt = (userId: string, fingerprint: string) =>
  readSubmissions(userId).some((item) => item.fingerprint === fingerprint && isRecent(item));

export const hasUnconfirmedOrder = (userId: string) => readSubmissions(userId).some(isRecent);

// The three below read and then write, so call them inside lockCheckout

export function reserveSubmission(userId: string, fingerprint: string, isConfirmed = false) {
  const saved = readSubmissions(userId);
  const lastTry = saved.find((item) => item.fingerprint === fingerprint && isRecent(item));
  const attemptId = crypto.randomUUID();
  if (lastTry) {
    // A refusal can only settle a key if this was the only request using it.
    lastTry.pendingAttempt = lastTry.pendingAttempt === undefined ? attemptId : null;
    saveSubmissions(userId, saved);
    return { submissionKey: lastTry.submissionKey, attemptId, isRetry: true };
  }
  if (saved.length > 0 && !isConfirmed) throw new PlaceOrderError("unconfirmed");

  let others = saved.filter((item) => item.fingerprint !== fingerprint);
  // Never drops one that can still be tried again, that could order it twice
  if (others.length >= maxSubmissions) others = others.filter(isRecent);
  if (others.length >= maxSubmissions) throw new PlaceOrderError("tooManyUnconfirmed");

  const submissionKey = crypto.randomUUID();
  saveSubmissions(userId, [
    ...others,
    { submissionKey, fingerprint, sentAt: Date.now(), pendingAttempt: attemptId },
  ]);
  return { submissionKey, attemptId, isRetry: false };
}

export const hasSubmission = (userId: string, submissionKey: string) =>
  readSubmissions(userId).some((item) => item.submissionKey === submissionKey);

// Only this one, the others are still waiting for an answer.
// Old ones can go too once the customer was warned about them and ordered anyway
export function clearSubmission(userId: string, submissionKey: string, isOldCleared = false) {
  const left = readSubmissions(userId).filter(
    (item) => item.submissionKey !== submissionKey && (!isOldCleared || isRecent(item)),
  );
  saveSubmissions(userId, left);
}

// Without these, two tabs could order the same cart twice
export const canOrderSafely = () => "locks" in navigator && "randomUUID" in crypto;

// One tab at a time for each customer. Not held while sending, so a slow answer blocks nobody
export function lockCheckout<T>(userId: string, work: () => T | Promise<T>) {
  const signal = AbortSignal.timeout(10_000);
  return navigator.locks.request(`checkout:${userId}`, { signal }, async () => {
    // Chrome can give the lock to this tab a moment before it shows what the last tab saved
    await new Promise((resolve) => setTimeout(resolve, 50));
    return work();
  });
}

const getSendingLock = (userId: string, fingerprint: string) =>
  `checkout-sending:${userId}:${fingerprint}`;

// Shared, so tabs don't wait for each other. The browser frees it if the tab closes
export function markAsSending<T>(userId: string, fingerprint: string, send: () => Promise<T>) {
  return navigator.locks.request(getSendingLock(userId, fingerprint), { mode: "shared" }, send);
}

// A late refusal may arrive after another tab lost a successful response.
// Only retire a non-overlapping attempt. Otherwise keep the key for a replay.
export function finishFailedAttempt(
  userId: string,
  fingerprint: string,
  { submissionKey, attemptId }: ReturnType<typeof reserveSubmission>,
  refused: boolean,
) {
  return lockCheckout(userId, () =>
    navigator.locks.request(getSendingLock(userId, fingerprint), { ifAvailable: true }, (lock) => {
      if (!lock) return;
      const saved = readSubmissions(userId);
      const current = saved.find((item) => item.submissionKey === submissionKey);
      if (!current || current.pendingAttempt === undefined) return;
      if (current.pendingAttempt !== null && current.pendingAttempt !== attemptId) return;

      if (refused && current.pendingAttempt === attemptId) {
        clearSubmission(userId, submissionKey);
      } else {
        delete current.pendingAttempt;
        saveSubmissions(userId, saved);
      }
    }),
  );
}
