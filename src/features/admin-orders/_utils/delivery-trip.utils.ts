import type {
  ConflictCode,
  DriverConflictCode,
  TripConflictCode,
} from "@/shared/_utils/service-error.utils";
import type { AdminDeliveryTrip } from "../_types/admin-delivery-trips.types";

export type DispatchConflictCode =
  | TripConflictCode
  | Extract<ConflictCode, "ORDER_STATE_CONFLICT">
  | Extract<DriverConflictCode, "DRIVER_NOT_ELIGIBLE" | "DRIVER_UNAVAILABLE" | "DRIVER_BUSY">;

// cause is the HTTP status, the same as in the other requests. undefined when no answer came back
export class DispatchError extends Error {
  constructor(
    status: number | undefined,
    public readonly code?: DispatchConflictCode,
  ) {
    super("Dispatch failed", { cause: status });
    this.name = "DispatchError";
  }
}

const conflictMessages: Record<DispatchConflictCode, true> = {
  TRIP_CHANGED: true,
  TRIP_NOT_PREPARING: true,
  DRIVER_NOT_ELIGIBLE: true,
  DRIVER_UNAVAILABLE: true,
  DRIVER_BUSY: true,
  ORDER_STATE_CONFLICT: true,
};

export type DispatchProblem = DispatchConflictCode | "noAccess" | "missing" | "failed" | "unknown";

// The name of the translated message
export function getDispatchProblem(error: Error): DispatchProblem {
  if (error.cause === 401 || error.cause === 403) return "noAccess";
  if (error.cause === 404) return "missing";
  if (error.cause === 409) {
    const code = error instanceof DispatchError ? error.code : undefined;
    return code && Object.hasOwn(conflictMessages, code) ? code : "ORDER_STATE_CONFLICT";
  }
  if (error.cause === 400 || error.cause === 415 || error.cause === 500) return "failed";
  // It could have been saved, only the trip can tell
  return "unknown";
}

// Any difference and the admin has to look again. Both come from the same API, so the order of fields matches.
// Whether it can leave has a message of its own, so it isn't a change to the trip
export const isSameTrip = (a: AdminDeliveryTrip, b: AdminDeliveryTrip) =>
  JSON.stringify({ ...a, dispatchBlocker: null }) === JSON.stringify({ ...b, dispatchBlocker: null });

export type WithdrawalConflictCode =
  | Extract<TripConflictCode, "TRIP_NOT_PREPARING">
  | Extract<ConflictCode, "INVALID_ORDER_TRANSITION" | "ORDER_STATE_CONFLICT">
  | Extract<DriverConflictCode, "DELIVERY_ATTEMPT_CHANGED">;

// The same idea as DispatchError
export class WithdrawalError extends Error {
  constructor(
    status: number | undefined,
    public readonly code?: WithdrawalConflictCode,
  ) {
    super("Withdrawal failed", { cause: status });
    this.name = "WithdrawalError";
  }
}

const withdrawalConflicts: Record<WithdrawalConflictCode, true> = {
  TRIP_NOT_PREPARING: true,
  INVALID_ORDER_TRANSITION: true,
  ORDER_STATE_CONFLICT: true,
  DELIVERY_ATTEMPT_CHANGED: true,
};

export type WithdrawalProblem =
  | WithdrawalConflictCode
  | "noAccess"
  | "missing"
  | "invalid"
  | "failed"
  | "unknown";

// The name of the translated message
export function getWithdrawalProblem(error: Error): WithdrawalProblem {
  if (error.cause === 401 || error.cause === 403) return "noAccess";
  if (error.cause === 404) return "missing";
  if (error.cause === 409) {
    const code = error instanceof WithdrawalError ? error.code : undefined;
    return code && Object.hasOwn(withdrawalConflicts, code) ? code : "ORDER_STATE_CONFLICT";
  }
  if (error.cause === 400 || error.cause === 415) return "invalid";
  // It could have been saved, only the order can tell
  return error.cause === 500 ? "failed" : "unknown";
}
