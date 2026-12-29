import type { OrderActionName } from "@/features/admin-orders/_types/admin-order-actions.types";
import type { AdminOrderDetails } from "@/features/admin-orders/_types/admin-order-details.types";
import { getOrderState } from "./order-details.utils";

// Which buttons to show. The API has the last word on what is allowed
export function getOrderActions(order: AdminOrderDetails): OrderActionName[] {
  // A driver has it, so the API would refuse all of them
  if (order.deliveryAttempts.some(({ status }) => status === "ASSIGNED")) return [];

  const latest = order.deliveryAttempts.at(-1);
  switch (order.status) {
    case "PENDING":
      return ["accept", "reject"];
    case "IN_PROGRESS":
      return ["assign", "cancel"];
    case "FAILED_DELIVERY":
      return latest?.status === "FAILED" && !latest.resolution ? ["reassign", "close-failure"] : [];
    default:
      return [];
  }
}

// Nothing is left to do with these, so offer the way back to the list
export const isFinished = (order: AdminOrderDetails) =>
  ["DELIVERED", "REJECTED", "CANCELLED", "FAILURE_CLOSED"].includes(getOrderState(order));

// The rules are in the shared schema, this only names the message for the one that failed
export function getReasonProblem(type: string) {
  if (type === "too_small" || type === "invalid_type") return "required";
  return type === "too_big" ? "tooLong" : "invalid";
}
