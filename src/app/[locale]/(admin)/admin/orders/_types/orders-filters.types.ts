import type { useOrdersFilters } from "@/features/admin-orders/_hooks/use-orders-filters";
import type { AdminOrderDriver } from "@/features/admin-orders/_types/admin-orders.types";

type OrdersFiltersState = ReturnType<typeof useOrdersFilters>;

export type OrdersManagementProps = {
  canExport?: boolean;
  userId: string;
  // The restaurant's, it decides which day is today
  timeZone: string;
  // Like "EGP"
  currency: string;
};

export type DriverFilterProps = {
  driverId: string | undefined;
  onChange: OrdersFiltersState["setDriverId"];
  // undefined until they load
  drivers: AdminOrderDriver[] | undefined;
  isError: boolean;
  onRetry: () => void;
};

export type DateFilterProps = {
  // "YYYY-MM-DD"
  date: string | undefined;
  endDate?: string;
  onChange: OrdersFiltersState["setDate"];
  timeZone: string;
};

export type OrdersFiltersProps = Pick<
  OrdersFiltersState,
  | "filters"
  | "searchInput"
  | "setSearchInput"
  | "setStatus"
  | "setDate"
  | "setBuyer"
  | "setDriverId"
  | "hasActiveFilters"
  | "clearFilters"
> & {
  timeZone: string;
  drivers: DriverFilterProps["drivers"];
  isDriversError: boolean;
  onDriversRetry: () => void;
};
