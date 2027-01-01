import type { AdminCustomer } from "@/features/admin-customers/_types/admin-customers.types";
import type { RestaurantFormat } from "../admin/orders/[orderId]/_types/order-details.types";

// The customer and driver details pages, and the settings page's load errors. Each namespace has the same keys
export type AccountNoticeProps = RestaurantFormat & {
  namespace: "Admin.Customers.Details.Notice" | "Admin.Drivers.Details.Notice";
  account: Pick<AdminCustomer, "accountStatus" | "archivedAt" | "suspension">;
};

export type AccountProblemProps = {
  namespace:
    | "Admin.Customers.Details.Problems"
    | "Admin.Drivers.Details.Problems"
    | "Admin.Settings.Problems"
    | "Admin.Home.Problems";
  // From the API. undefined when the network failed
  status: unknown;
  onRetry: () => void;
};
