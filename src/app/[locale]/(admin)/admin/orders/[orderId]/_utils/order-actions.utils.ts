import type { OrderActionName } from "@/features/admin-orders/_types/admin-order-actions.types";
import type { AdminOrderDetails } from "@/features/admin-orders/_types/admin-order-details.types";
import {
  isDriverAction,
  type OrderActionProblem,
} from "@/features/admin-orders/_utils/admin-order-actions.utils";
import { getOrderState } from "./order-details.utils";

// Which buttons to show. The API has the last word on what is allowed.
// Cancelling and closing a failed delivery have a permission of their own, the rest come with the page
export function getOrderActions(order: AdminOrderDetails, canCancel = true): OrderActionName[] {
  const latest = order.deliveryAttempts.at(-1);
  const active = order.deliveryAttempts.filter(({ status }) => status === "ASSIGNED").length;
  // A driver has it, so all the API may allow is giving it to another one
  if (active > 0) {
    const canReplace =
      order.status === "OUT_FOR_DELIVERY" && active === 1 && latest?.status === "ASSIGNED";
    return canReplace ? ["replace-driver"] : [];
  }

  switch (order.status) {
    case "PENDING":
      return ["accept", "reject"];
    case "IN_PROGRESS":
      return canCancel ? ["assign", "cancel"] : ["assign"];
    case "FAILED_DELIVERY":
      if (latest?.status !== "FAILED" || latest.resolution) return [];
      return canCancel ? ["reassign", "close-failure"] : ["reassign"];
    default:
      return [];
  }
}

// Nothing is left to do with these, so offer the way back to the list
export const isFinished = (order: AdminOrderDetails) =>
  ["DELIVERED", "REJECTED", "CANCELLED", "FAILURE_CLOSED"].includes(getOrderState(order));

type FailedAction = {
  problem: OrderActionProblem;
  action: OrderActionName;
  // The order's real status isn't known
  isOutdated: boolean;
  isStillPossible: boolean;
  // Refused because of the order, not the driver
  isConflict: boolean;
};

// The name of the message under "problems" for an action that didn't work.
// The details page and the operations board both use it
export function getProblemMessage({
  problem,
  action,
  isOutdated,
  isStillPossible,
  isConflict,
}: FailedAction) {
  if (problem === "failed" || problem === "noAnswer") {
    if (isOutdated) return "unknown";
    // It may have been this action that worked, only the activity can tell
    return isStillPossible ? "failed" : "changed";
  }
  if (problem === "invalid") return isDriverAction(action) ? "invalidDriver" : "invalid";
  // Choosing another driver doesn't help when the order changed too
  return isConflict || isStillPossible ? problem : "changed";
}

// The rules are in the shared schema, this only names the message for the one that failed
export function getReasonProblem(type: string) {
  if (type === "too_small" || type === "invalid_type") return "required";
  return type === "too_big" ? "tooLong" : "invalid";
}
