import type { AccountStatus } from "@/features/admin-customers/_types/admin-customers.types";
import type { AdminDriver } from "@/features/admin-drivers/_types/admin-drivers.types";
// The restaurant's time zone and currency, the same as an order's page gets
import type { RestaurantFormat } from "../../../orders/[orderId]/_types/order-details.types";

export type DriverDetailsProps = RestaurantFormat & {
  // From the session the server checked
  userId: string;
  // User.id from the URL, not checked yet
  driverId: string;
};

export type DriverDeliveryHistoryProps = DriverDetailsProps;

export type DriverSectionProps = RestaurantFormat & {
  driver: AdminDriver;
};

export type DriverPerformanceProps = {
  driver: AdminDriver;
};

export type DriverAccountCardProps = {
  status: AccountStatus;
};
