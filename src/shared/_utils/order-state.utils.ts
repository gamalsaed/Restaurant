import type { DeliveryAttempt } from "@/generated/prisma/client";
import type { OrderStatus } from "@/generated/prisma/enums";

export type OrderState = OrderStatus | "REASSIGNED" | "FAILURE_CLOSED";

// The status, with the two cases that only the delivery attempts know about.
// The attempts go from the first to the latest
export function getOrderState({
  status,
  deliveryAttempts,
}: {
  status: OrderStatus;
  deliveryAttempts: Pick<DeliveryAttempt, "resolution">[];
}): OrderState {
  if (
    status === "OUT_FOR_DELIVERY" &&
    deliveryAttempts.some(({ resolution }) => resolution === "REASSIGNED")
  ) {
    return "REASSIGNED";
  }
  if (status === "FAILED_DELIVERY" && deliveryAttempts.at(-1)?.resolution === "CLOSED") {
    return "FAILURE_CLOSED";
  }
  return status;
}
