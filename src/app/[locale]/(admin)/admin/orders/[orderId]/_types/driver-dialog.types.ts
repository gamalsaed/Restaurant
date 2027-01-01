import type { DriverActionName } from "@/features/admin-orders/_types/admin-order-actions.types";
import type { DriverOption } from "@/features/admin-orders/_types/admin-order-drivers.types";
import type { AdminOrderDriver } from "@/features/admin-orders/_types/admin-orders.types";
import type { DriverPicker } from "../_hooks/use-driver-picker";
import type { OrderDialogProps } from "./order-actions.types";
import type { RestaurantFormat } from "./order-details.types";

export type DriverPickerOptions = {
  userId: string;
  orderId: string;
  // Set when the server said no to the driver, not to the order
  refusal: Error | undefined;
};

// Which waiting trip Go was pressed for
export type TripToSend = { driverId: string; tripId: string };

export type DriverDialogProps = OrderDialogProps & RestaurantFormat & {
  action: DriverActionName;
  userId: string;
  // The reason only comes from changing the driver of an order that is on the way,
  // and the attempts only when every order of its trip moves
  onConfirm: (driverId: string, reason?: string, expectedTripAttemptIds?: string[]) => void;
  refusal: Error | undefined;
};

export type ReplaceDriverReviewProps = RestaurantFormat &
  Omit<OrderDialogProps, "order"> & {
    userId: string;
    tripId: string;
    // The delivery of the order the admin started from
    attemptId: string;
    orderNumber: number;
    currentDriver: AdminOrderDriver;
    newDriver: AdminOrderDriver;
    reason: string;
    reasonProblem: string | undefined;
    onReasonChange: (reason: string) => void;
    onConfirm: (expectedTripAttemptIds?: string[]) => void;
    // Back to the list of drivers
    onBack: () => void;
  };

export type DriverListProps = {
  picker: DriverPicker;
  labelId: string;
  // Who has the order now, so they can't be chosen again
  currentDriverId?: string;
  // Only given when assigning. Without it there is no Go button
  onGo?: (trip: TripToSend) => void;
};

export type DriverRowProps = {
  driver: DriverOption;
  isSelected: boolean;
  isCurrent: boolean;
  onGo?: (trip: TripToSend) => void;
  isGoDisabled?: boolean;
};
