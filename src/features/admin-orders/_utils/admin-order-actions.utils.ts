import type {
  ConflictCode,
  DriverConflictCode,
  TripConflictCode,
} from "@/shared/_utils/service-error.utils";
import type {
  AdminOrderActionResult,
  DriverActionName,
  OrderActionName,
} from "../_types/admin-order-actions.types";
import type { AssignedDriverResult } from "../_types/admin-order-drivers.types";

export const isDriverAction = (
  action: OrderActionName,
): action is DriverActionName =>
  action === "assign" || action === "reassign" || action === "replace-driver";

export const isDriverResult = (
  result: AdminOrderActionResult,
): result is AssignedDriverResult =>
  result.action === "ASSIGNED" || result.action === "REASSIGNED";

// Every 409 an order action can answer with
type ActionConflictCode =
  | ConflictCode
  | DriverConflictCode
  // From moving every order of a trip to another driver
  | Extract<TripConflictCode, "TRIP_CHANGED">;

// cause is the HTTP status, the same as in the other requests. undefined when no answer came back
export class OrderActionError extends Error {
  constructor(
    status: number | undefined,
    public readonly code?: ActionConflictCode,
  ) {
    super("Order action failed", { cause: status });
    this.name = "OrderActionError";
  }
}

const conflictMessages: Record<ActionConflictCode, true> = {
  INVALID_ORDER_TRANSITION: true,
  ORDER_STATE_CONFLICT: true,
  DELIVERY_FAILURE_NOT_FOUND: true,
  DELIVERY_FAILURE_ALREADY_RESOLVED: true,
  DELIVERY_ATTEMPT_CHANGED: true,
  DRIVER_NOT_ELIGIBLE: true,
  DRIVER_UNAVAILABLE: true,
  DRIVER_BUSY: true,
  DRIVER_ALREADY_ASSIGNED: true,
  TRIP_CHANGED: true,
};

export type OrderActionProblem =
  | ActionConflictCode
  | "driverMissing"
  | "invalid"
  | "failed"
  | "noAnswer";

// The order is fine, the admin only has to choose someone else
export const isDriverProblem = (problem: OrderActionProblem) =>
  [
    "DRIVER_NOT_ELIGIBLE",
    "DRIVER_UNAVAILABLE",
    "DRIVER_BUSY",
    "DRIVER_ALREADY_ASSIGNED",
    "driverMissing",
  ].includes(problem);

// The name of the translated message
export function getOrderActionProblem(error: Error): OrderActionProblem {
  if (error.cause === 409) {
    const code = error instanceof OrderActionError ? error.code : undefined;
    return code && Object.hasOwn(conflictMessages, code)
      ? code
      : "ORDER_STATE_CONFLICT";
  }
  // A missing order leaves the page, so here it can only be the driver
  if (error.cause === 404) return "driverMissing";
  if (error.cause === 400 || error.cause === 415) return "invalid";
  return error.cause === 500 ? "failed" : "noAnswer";
}
