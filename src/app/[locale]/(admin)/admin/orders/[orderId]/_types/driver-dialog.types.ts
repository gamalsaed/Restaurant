import type { DriverActionName } from "@/features/admin-orders/_types/admin-order-actions.types";
import type { DriverOption } from "@/features/admin-orders/_types/admin-order-drivers.types";
import type { DriverPicker } from "../_hooks/use-driver-picker";
import type { OrderDialogProps } from "./order-actions.types";

export type DriverPickerOptions = {
  userId: string;
  orderId: string;
  // Set when the server said no to the driver, not to the order
  refusal: Error | undefined;
};

export type DriverDialogProps = OrderDialogProps & {
  action: DriverActionName;
  userId: string;
  // The reason only comes from changing the driver of an order that is on the way
  onConfirm: (driverId: string, reason?: string) => void;
  refusal: Error | undefined;
};

export type DriverListProps = {
  picker: DriverPicker;
  labelId: string;
  // Who has the order now, so they can't be chosen again
  currentDriverId?: string;
};

export type DriverRowProps = { driver: DriverOption; isSelected: boolean; isCurrent: boolean };
