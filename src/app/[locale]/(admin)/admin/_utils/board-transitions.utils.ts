import type { AdminOrderDetails } from "@/features/admin-orders/_types/admin-order-details.types";
import type { AdminOrderListItem } from "@/features/admin-orders/_types/admin-orders.types";
import {
  getOrderActionProblem,
  isDriverProblem,
} from "@/features/admin-orders/_utils/admin-order-actions.utils";
import type { OrderStatus } from "@/generated/prisma/enums";
import { getOrderActions, getProblemMessage } from "../orders/[orderId]/_utils/order-actions.utils";
import { getOrderState } from "../orders/[orderId]/_utils/order-details.utils";
import type { BoardDrop, BoardTransition, DropState } from "../_types/operations-board.types";

// The moves a drag may ask for, the same ones the API allows. It's only for the screen,
// the server still decides
const transitions: Partial<Record<OrderStatus, BoardTransition>> = {
  PENDING: { to: "IN_PROGRESS", action: "accept" },
  IN_PROGRESS: { to: "OUT_FOR_DELIVERY", action: "assign" },
  FAILED_DELIVERY: { to: "OUT_FOR_DELIVERY", action: "reassign" },
};

// The board only has the status. A failed delivery can be closed already, and only the
// order's details tell, so that is checked after the drop
export const getBoardTransition = (status: OrderStatus) => transitions[status];

// What a released card asks for. undefined when it wasn't released on a column that takes it
export function getBoardDrop(
  { id, status }: AdminOrderListItem,
  overId: string | number | undefined,
): BoardDrop | undefined {
  const transition = getBoardTransition(status);
  if (!transition || transition.to !== overId) return undefined;
  return { orderId: id, from: status, ...transition };
}

// What the latest board says happened to a dropped order. undefined when nothing did, or when
// there is no data to tell. A failed refresh keeps the last data, so it can't look like "left"
export function getBoardChange(
  orders: AdminOrderListItem[] | undefined,
  { orderId, from }: Pick<BoardDrop, "orderId" | "from">,
) {
  if (!orders) return undefined;
  const order = orders.find(({ id }) => id === orderId);
  if (!order) return "left";
  return order.status === from ? undefined : "changed";
}

// Why the latest details don't allow the drop, as the name of a message under "problems".
// The details page shows its buttons by the same rule
export function getDropRefusal(order: AdminOrderDetails, action: BoardTransition["action"]) {
  if (getOrderActions(order).includes(action)) return undefined;
  return getOrderState(order) === "FAILURE_CLOSED" ? "DELIVERY_FAILURE_ALREADY_RESOLVED" : "changed";
}

const isAccessError = (error: Error | null) => error?.cause === 401 || error?.cause === 403;

// Why an open dialog has nothing left to confirm, as the name of a message.
// undefined while it still has
export function getDropEnd({
  drop,
  orders,
  order,
  reviewed,
  detailsError,
  actionError,
  request,
  isPending,
  isSaved,
  isOutdated,
}: DropState) {
  // A request on its way is left alone, its answer decides
  if (isPending || isSaved) return undefined;
  if (isAccessError(actionError) || isAccessError(detailsError)) return "noAccess";
  if (detailsError?.cause === 404) return "changed";

  const boardChange = getBoardChange(orders, drop);
  // Until the details were checked there is nothing to compare them with
  const isChecked = reviewed !== undefined && order !== undefined;
  const refusal = isChecked ? getDropRefusal(order, drop.action) : undefined;
  const isNewAttempt = isChecked && reviewed.attemptId !== order.deliveryAttempts.at(-1)?.id;
  const isStillPossible = !boardChange && !refusal && !isNewAttempt;

  const problem = actionError && getOrderActionProblem(actionError);
  // The order still needs a driver, so another one can be chosen
  const isRefused = problem !== null && isDriverProblem(problem);
  const isConflict = actionError?.cause === 409 && !isRefused;
  // What happened to the request says more than what the board shows
  if (problem && request && (isConflict || (!isStillPossible && !isRefused))) {
    return getProblemMessage({
      problem,
      action: request,
      isOutdated,
      isStillPossible,
      isConflict,
    });
  }
  return isStillPossible ? undefined : (refusal ?? boardChange ?? "changed");
}
