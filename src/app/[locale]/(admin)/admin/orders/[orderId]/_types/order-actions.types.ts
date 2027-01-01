import type { ComponentProps } from "react";
import type {
  AdminOrderActionResult,
  DriverActionName,
  OrderReasonAction,
} from "@/features/admin-orders/_types/admin-order-actions.types";
import type { AdminOrderDetails } from "@/features/admin-orders/_types/admin-order-details.types";
import type { RestaurantFormat } from "./order-details.types";

export type OrderActionsProps = RestaurantFormat & {
  userId: string;
  order: AdminOrderDetails;
  canCancel: boolean;
  backHref: string;
  onRefresh: () => void;
  isRefreshing: boolean;
};

export type OrderDialogProps = {
  order: AdminOrderDetails;
  isPending: boolean;
  // Already translated
  error: string | undefined;
  // We don't know the order's real status, so confirming has to wait
  isOutdated: boolean;
  onRefresh: () => void;
  isRefreshing: boolean;
};

export type OrderReasonFieldProps = ComponentProps<"textarea"> & {
  label: string;
  // Without the spaces around it, the way it is saved
  length: number;
  // The name of the rule it broke
  problem: string | undefined;
};

export type OrderActionFormProps = OrderDialogProps & {
  action: OrderReasonAction;
  onConfirm: (reason: string) => void;
};

export type OrderActionSuccessProps = (
  | { action: OrderReasonAction; reason: string }
  // movedCount is how many orders a driver change of a trip order moved
  | { action: DriverActionName; driverName: string; movedCount?: number }
) & {
  result: AdminOrderActionResult;
  isOutdated: boolean;
  backHref: string;
};
