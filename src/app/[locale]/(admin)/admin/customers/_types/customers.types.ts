import type { useCustomersFilters } from "@/features/admin-customers/_hooks/use-customers-filters";
import type {
  AdminCustomerListItem,
  AdminCustomerStatistics,
} from "@/features/admin-customers/_types/admin-customers.types";
import type { Pagination } from "@/features/admin-orders/_types/admin-orders.types";

type CustomersFiltersState = ReturnType<typeof useCustomersFilters>;

export type CustomersManagementProps = {
  // From the session the server checked
  userId: string;
  // The restaurant's, for every date
  timeZone: string;
};

export type CustomerStatisticsProps = {
  // undefined until they load
  statistics: AdminCustomerStatistics | undefined;
  isError: boolean;
  timeZone: string;
};

export type CustomersFiltersProps = Pick<
  CustomersFiltersState,
  "filters" | "searchInput" | "setSearchInput" | "setStatus" | "hasActiveFilters" | "clearFilters"
>;

export type CustomersTableProps = {
  // undefined until they load
  customers: AdminCustomerListItem[] | undefined;
  pagination: Pagination | undefined;
  onPageChange: CustomersFiltersState["setPage"];
  hasActiveFilters: boolean;
  // The View links carry them, so "back" opens the same list
  filters: CustomersFiltersState["filters"];
  isLoading: boolean;
  isFetching: boolean;
  isError: boolean;
  onRetry: () => void;
  timeZone: string;
};
