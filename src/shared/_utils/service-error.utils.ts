import type { CategoryConflictCode } from "../_types/admin-categories.types";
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
  | "DELIVERY_ATTEMPT_CHANGED";

// The request is fine, but what is saved now doesn't allow it
export class ConflictError extends Error {
  constructor(
    public readonly code: ConflictCode | DriverConflictCode | CategoryConflictCode,
    message: string,
  ) {
    super(message);
    this.name = "ConflictError";
  }
}
