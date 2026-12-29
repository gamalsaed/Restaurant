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
  onConfirm: (driverId: string) => void;
  refusal: Error | undefined;
};

export type DriverListProps = { picker: DriverPicker; labelId: string };

export type DriverRowProps = { driver: DriverOption; isSelected: boolean };
