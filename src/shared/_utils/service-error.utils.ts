import type { CategoryConflictCode } from "../_types/admin-categories.types";
import type { ProductConflictCode } from "../_types/admin-products.types";
import type { DeliveryProblem } from "../_types/delivery-zone.types";

export type ServiceErrorCode = "not-found" | DeliveryProblem;

// An expected failure in a service. The API turns it into a status, the web into a translated message.
// Clients can see the message, so keep private details out of it
export class ServiceError extends Error {
  constructor(
    public readonly code: ServiceErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "ServiceError";
  }
}

// Stable names, so the UI can show its own translated message
export type ConflictCode =
  | "INVALID_ORDER_TRANSITION"
  | "ORDER_STATE_CONFLICT"
  | "DELIVERY_FAILURE_NOT_FOUND"
  | "DELIVERY_FAILURE_ALREADY_RESOLVED";

// Only from giving an order to a driver
export type DriverConflictCode =
  | "DRIVER_NOT_ELIGIBLE"
  | "DRIVER_UNAVAILABLE"
  | "DRIVER_BUSY"
  | "DELIVERY_ATTEMPT_CHANGED"
  | "DRIVER_ALREADY_ASSIGNED";

// Only from sending a delivery trip out
export type TripConflictCode =
  // Already on the way, finished or cancelled
  | "TRIP_NOT_PREPARING"
  // The orders in it are not the ones the admin looked at
  | "TRIP_CHANGED";

// The database was busy and nothing was saved. The same order can be sent again
export type OrderConflictCode =
  | "ORDER_NOT_SAVED"
  // The delivery fee is not the one the customer saw
  | "DELIVERY_FEE_CHANGED"
  // The saved address was edited since the customer looked at it
  | "DELIVERY_ADDRESS_CHANGED"
  // The food doesn't cost what the customer saw any more
  | "ORDER_PRICE_CHANGED"
  // The coupon takes off another amount than the customer saw
  | "COUPON_DISCOUNT_CHANGED";

// What a customer is told about a failed delivery quote, whatever exactly went wrong
export type DeliveryQuoteProblem =
  | "NO_ROUTE"
  | "ADDRESS_LOCATION_INVALID"
  | "ROUTING_RATE_LIMITED"
  | "ROUTING_TIMEOUT"
  | "ROUTING_UNAVAILABLE"
  | "DELIVERY_PRICING_UNAVAILABLE";

// Only from an admin editing or closing a customer's account
export type CustomerConflictCode =
  | "CUSTOMER_CHANGED"
  | "CUSTOMER_NOT_EDITABLE"
  | "CUSTOMER_INVALID_TRANSITION"
  | "CUSTOMER_HAS_ACTIVE_ORDERS";

// Only from an admin creating a driver account
export type DriverAccountConflictCode = "EMAIL_TAKEN" | "USERNAME_TAKEN";

// Only from an admin editing a driver's details
export type DriverEditConflictCode = "DRIVER_CHANGED" | "DRIVER_ARCHIVED";

// Only from an admin changing a driver's account or availability
export type DriverManageConflictCode =
  | "DRIVER_CHANGED"
  | "DRIVER_NOT_MANAGEABLE"
  | "DRIVER_INVALID_TRANSITION"
  | "DRIVER_HAS_ACTIVE_DELIVERY"
  | "DRIVER_NOT_ACTIVE";

// Only from a driver saving how a delivery ended. DELIVERY_ATTEMPT_CHANGED can come from there too
export type DeliveryOutcomeConflictCode = "DELIVERY_ALREADY_RECORDED";

// Only from an admin saving the restaurant settings
export type SettingsConflictCode = "SETTINGS_CHANGED";

// Only from the owner changing a staff account
export type StaffConflictCode = "STAFF_CHANGED" | "STAFF_OWN_ACCESS";

// Only from staff managing the coupons
export type CouponAdminConflictCode = "COUPON_CHANGED" | "COUPON_CODE_TAKEN";

// Only from staff saving the home page
export type HomeConflictCode = "HOME_CHANGED";

// The request is fine, but what is saved now doesn't allow it
export class ConflictError extends Error {
  constructor(
    public readonly code:
      | ConflictCode
      | DriverConflictCode
      | TripConflictCode
      | OrderConflictCode
      | CustomerConflictCode
      | DriverAccountConflictCode
      | DriverEditConflictCode
      | DriverManageConflictCode
      | DeliveryOutcomeConflictCode
      | CategoryConflictCode
      | ProductConflictCode
      | SettingsConflictCode
      | StaffConflictCode
      | CouponAdminConflictCode
      | HomeConflictCode,
    message: string,
  ) {
    super(message);
    this.name = "ConflictError";
  }
}

const checkoutMessages = {
  RESTAURANT_NOT_CONFIGURED: "The restaurant is not set up to take orders yet",
  RESTAURANT_CLOSED: "The restaurant is closed now",
  MINIMUM_ORDER_NOT_REACHED: "The order is below the minimum amount",
  EMPTY_CART: "The cart is empty",
  CUSTOMER_INFO_INCOMPLETE: "The account needs a name and a valid phone number",
  PRODUCT_NOT_FOUND: "This product is not on the menu",
  PRODUCT_UNAVAILABLE: "This product is not available now",
  PRODUCT_PRICE_UNVERIFIED: "The price of this item is not confirmed yet",
  INVALID_VARIANT: "This choice doesn't belong to the product",
  VARIANT_UNAVAILABLE: "This choice is not available now",
  INVALID_WEIGHT: "This weight can't be ordered for the product",
  INVALID_EXTRA: "An extra can't be added to this product",
  INVALID_QUANTITY: "The quantity is not valid",
  INVALID_CHECKOUT_TOTAL: "The total is not valid",
  ACCOUNT_NOT_ACTIVE: "This account can't place orders",
  // One answer for a code that doesn't exist, is off, out of its dates or used up,
  // so nobody can find out which codes exist
  COUPON_NOT_AVAILABLE: "This coupon can't be used",
  COUPON_ALREADY_USED: "This account has used the coupon as often as it may",
  COUPON_MINIMUM_NOT_REACHED: "The order is below the coupon's minimum amount",
  COUPON_NOT_APPLICABLE: "The coupon doesn't apply to anything in this order",
  COUPON_RATE_LIMITED: "Too many wrong coupon codes, try again later",
};

export type CheckoutErrorCode = keyof typeof checkoutMessages;

// The cart or the account has to change before this order can be placed.
// Address and delivery problems keep using ServiceError
export class CheckoutError extends Error {
  constructor(
    public readonly code: CheckoutErrorCode,
    // The place of the item in the request, so the customer can find it
    public readonly itemIndex?: number,
    // Only when the order is too small, for the restaurant or for the coupon, so the customer knows how much is needed
    public readonly minimumOrderAmount?: string,
  ) {
    super(checkoutMessages[code]);
    this.name = "CheckoutError";
  }
}

// From working out a delivery fee. The codes are stable, so the UI can translate them
const deliveryPricingMessages = {
  // The setup needs fixing
  ROUTING_NOT_CONFIGURED: "Delivery pricing is not set up",
  ROUTING_ACCESS_DENIED: "Delivery pricing is not set up",
  ROUTING_REQUEST_REJECTED: "Delivery pricing is not set up",
  INVALID_RESTAURANT_LOCATION: "Delivery pricing is not set up",
  INVALID_PRICING_CONFIGURATION: "Delivery pricing is not set up",
  // Temporary, can work later
  ROUTING_TIMEOUT: "The delivery fee can't be calculated right now",
  ROUTING_RATE_LIMITED: "The delivery fee can't be calculated right now",
  ROUTING_UNAVAILABLE: "The delivery fee can't be calculated right now",
  ROUTING_INVALID_RESPONSE: "The delivery fee can't be calculated right now",
  // About this address
  NO_ROUTE: "No road route to this address",
  INVALID_CUSTOMER_LOCATION: "The address location is not valid",
  // Numbers that can't be charged
  INVALID_DISTANCE: "The delivery fee can't be calculated",
  INVALID_DELIVERY_FEE: "The delivery fee can't be calculated",
};

export type DeliveryPricingErrorCode = keyof typeof deliveryPricingMessages;

export class DeliveryPricingError extends Error {
  constructor(
    public readonly code: DeliveryPricingErrorCode,
    // Seconds, only when a limit of our own says when to try again
    public readonly retryAfter?: number,
  ) {
    super(deliveryPricingMessages[code]);
    this.name = "DeliveryPricingError";
  }
}
