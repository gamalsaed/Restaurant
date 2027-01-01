import type { ReactNode } from "react";
import type {
  CustomerProfile,
  CustomerProfileChanges,
} from "@/features/admin-customers/_types/admin-customers.types";
import type { AdminDriver } from "@/features/admin-drivers/_types/admin-drivers.types";
import type { AccountReview } from "../../../customers/[customerId]/_types/customer-details.types";
// The restaurant's time zone and currency, the same as an order's page gets
import type { RestaurantFormat } from "../../../orders/[orderId]/_types/order-details.types";
import type { OpenTripDialog } from "../../../orders/[orderId]/_types/trip-actions.types";

export type DriverDetailsProps = RestaurantFormat & {
  // From the session the server checked
  userId: string;
  // User.id from the URL, not checked yet
  driverId: string;
  // What this admin may do with orders. Only for showing, the API checks again
  canViewOrders: boolean;
  canProcess: boolean;
};

export type DriverDeliveryHistoryProps = Omit<DriverDetailsProps, "canViewOrders" | "canProcess">;

export type DriverSectionProps = RestaurantFormat & {
  driver: AdminDriver;
};

export type DriverAssignmentsProps = DriverSectionProps & {
  children?: ReactNode;
};

export type DriverTripProps = DriverSectionProps &
  Pick<DriverDetailsProps, "userId" | "canViewOrders" | "canProcess">;

export type DriverTripOrdersProps = Omit<DriverTripProps, "canProcess"> & {
  trip: NonNullable<AdminDriver["openTrip"]>;
  onOpen: OpenTripDialog;
};

export type DriverPerformanceProps = {
  driver: AdminDriver;
};

export type AvailabilityControlProps = {
  userId: string;
  driver: AdminDriver;
  // Loads the driver again. undefined when that failed
  onReload: () => Promise<AdminDriver | undefined>;
};

export type DriverAccountCardProps = AvailabilityControlProps & {
  // The list the admin came from
  listHref: string;
};

export type DriverAccountActionDialogProps = DriverAccountCardProps & {
  // undefined until an action is picked
  review: AccountReview<AdminDriver> | undefined;
  // Replaces the reviewed copy, only when the admin asks for the latest one
  onReview: (latest: AdminDriver) => void;
  isOpen: boolean;
  setOpen: (isOpen: boolean) => void;
};

export type EditDriverDialogProps = AvailabilityControlProps & {
  // Set when the driver can't be edited, they turn the button off and say why
  disabledProps?: {
    disabled: boolean;
    focusableWhenDisabled: boolean;
    "aria-describedby": string;
  };
};

// The driver as they were when the form opened
export type OpenedDriver = {
  // Changes with every open or reload, so the form starts again
  key: number;
  version: string;
  profile: CustomerProfile;
};

export type EditDriverFormProps = {
  // The values the form starts with
  profile: CustomerProfile;
  isSaving: boolean;
  // The driver changed since the form opened, so it can't be saved
  isStale: boolean;
  onSave: (changes: CustomerProfileChanges) => void;
  onCancel: () => void;
  children: ReactNode;
};
