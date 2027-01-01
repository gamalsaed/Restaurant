import type { ComponentProps, ReactNode } from "react";
import type { AdminDeliveryTripOrder } from "@/features/admin-orders/_types/admin-delivery-trips.types";
import type { AdminOrderDetails } from "@/features/admin-orders/_types/admin-order-details.types";
import type { Link } from "@/i18n/navigation";
import type { useTripDialog } from "../_hooks/use-trip-dialog";
import type { RestaurantFormat } from "./order-details.types";

// The delivery an admin is about to take out of a trip
export type WithdrawalTarget = {
  orderId: string;
  orderNumber: number;
  attemptId: string;
  tripId: string;
  driverId: string;
  driverName: string;
  // The trip is cancelled when nothing is left in it
  isLastOrder: boolean;
};

export type TripAction =
  // attemptId is set when it was opened from one order, which has to leave with the trip
  | { type: "go"; tripId: string; attemptId?: string }
  | ({ type: "withdraw" } & WithdrawalTarget);

export type TripDialog = ReturnType<typeof useTripDialog>["dialog"];
export type OpenTripDialog = ReturnType<typeof useTripDialog>["open"];

export type TripActionDialogProps = RestaurantFormat & {
  // From the session the server checked
  userId: string;
  dialog: TripDialog;
};

export type WithdrawAssignmentProps = {
  userId: string;
  target: WithdrawalTarget;
  // After the server saved it
  onWithdrawn: () => void;
};

export type TripOrderProps = RestaurantFormat & {
  order: AdminDeliveryTripOrder;
  // Set to make the order's number a link
  href?: ComponentProps<typeof Link>["href"];
  children?: ReactNode;
};

export type OrderTripProps = RestaurantFormat & {
  userId: string;
  order: AdminOrderDetails;
  // Only for showing the buttons, the API checks again
  canProcess: boolean;
};
