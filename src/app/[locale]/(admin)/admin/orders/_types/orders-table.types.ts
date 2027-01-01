import type { useOrdersFilters } from "@/features/admin-orders/_hooks/use-orders-filters";
import type { AdminOrderListItem, Pagination } from "@/features/admin-orders/_types/admin-orders.types";

type OrdersFiltersState = ReturnType<typeof useOrdersFilters>;

export type OrdersColumnsOptions = {
  userId?: string;
  // The restaurant's settings
  timeZone: string;
  currency: string;
  // Without it the button is disabled. Keep it the same function between renders
  onViewOrder?: (orderId: string) => void;
};

export type OrdersTableProps = OrdersColumnsOptions & {
  // undefined until they load
  orders: AdminOrderListItem[] | undefined;
  pagination: Pagination | undefined;
  onPageChange: OrdersFiltersState["setPage"];
  sorting: OrdersFiltersState["sorting"];
  onSortingChange: OrdersFiltersState["setSorting"];
  hasActiveFilters: boolean;
  isLoading: boolean;
  isFetching: boolean;
  isError: boolean;
  onRetry: () => void;
};
