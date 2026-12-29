import type { useOrdersFilters } from "@/features/admin-orders/_hooks/use-orders-filters";

type OrdersFiltersState = ReturnType<typeof useOrdersFilters>;

export type OrdersToolbarProps = {
  // All matching orders, not only this page. undefined while loading or after an error
  total: number | undefined;
  isLoading: boolean;
  sorting: OrdersFiltersState["sorting"];
  onSortingChange: OrdersFiltersState["setSorting"];
};
