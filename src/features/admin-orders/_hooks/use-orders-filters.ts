import { useQueryStates } from "nuqs";
import { useEffect, useMemo, useState } from "react";
import type { DataTableSorting } from "@/shared/_types/data-table.types";
import { maxSearchLength } from "../_schemas/admin-orders.schema";
import type { AdminOrdersQuery } from "../_types/admin-orders.types";
import {
  defaultFilters,
  fromTableSorting,
  hasUrlChanges,
  ordersUrlParsers,
  type OrdersUrlState,
  parseSearch,
  toAdminOrdersQuery,
  toTableSorting,
} from "../_utils/orders-filters.utils";

export const searchDelay = 400;
const noFilters = { buyer: null, status: null, driverId: null, date: null, endDate: null };

// Call it once per page and pass the values down, because each call has its own search text
export function useOrdersFilters() {
  // Back should undo a filter or a page change, so they are pushed
  const [url, setUrl] = useQueryStates(ordersUrlParsers, { history: "push" });

  // Customers' names and phones stay out of the URL and the browser history
  const [searchInput, setInput] = useState("");
  const [search, setSearch] = useState<string>();
  const typedSearch = parseSearch(searchInput);

  useEffect(() => {
    if (typedSearch === search) return;
    const timeout = setTimeout(() => {
      // Both land in one render, so the old search never loads with the new page
      setSearch(typedSearch);
      setUrl({ page: defaultFilters.page }, { history: "replace" });
    }, searchDelay);
    return () => clearTimeout(timeout);
  }, [typedSearch, search, setUrl]);

  function setSearchInput(value: string) {
    const input = value.slice(0, maxSearchLength);
    setInput(input);
    // Nothing to wait for when the search is cleared
    if (search && !parseSearch(input)) {
      setSearch(undefined);
      setUrl({ page: defaultFilters.page }, { history: "replace" });
    }
  }

  // Choosing the same value again shouldn't add a step to the browser history
  const updateUrl = (changes: Partial<OrdersUrlState>) =>
    void setUrl((current) => (hasUrlChanges(current, changes) ? changes : {}));

  const updateList = (changes: Partial<OrdersUrlState>) =>
    void setUrl((current) =>
      hasUrlChanges(current, changes) ? { ...changes, page: defaultFilters.page } : {},
    );

  function clearSearch() {
    setInput("");
    setSearch(undefined);
  }

  const filters = useMemo(() => toAdminOrdersQuery(url, search), [url, search]);

  return {
    filters,
    searchInput,
    setSearchInput,
    // undefined means all of them
    setStatus: (status: AdminOrdersQuery["status"]) => updateList({ status: status ?? null }),
    setBuyer: (value: string) => updateList({ buyer: ordersUrlParsers.buyer.parse(value) }),
    setDriverId: (driverId: string | undefined) =>
      updateList({ driverId: ordersUrlParsers.driverId.parse(driverId ?? "") }),
    // "YYYY-MM-DD"
    setDate: (date: string | undefined) =>
      updateList({ date: ordersUrlParsers.date.parse(date ?? ""), endDate: null }),
    setPage: (page: number) =>
      updateUrl({ page: ordersUrlParsers.page.parse(String(page)) ?? defaultFilters.page }),
    setLimit: (limit: number) =>
      updateList({ limit: ordersUrlParsers.limit.parse(String(limit)) ?? defaultFilters.limit }),
    // These two have the shape DataTable uses
    sorting: toTableSorting(filters),
    setSorting: (sorting: DataTableSorting) => {
      const changes = fromTableSorting(sorting);
      if (changes) updateList(changes);
    },
    hasActiveFilters: Boolean(
      filters.search || filters.buyer || filters.status || filters.driverId || filters.date,
    ),
    // Keeps the sorting and the page size
    clearFilters: () => {
      clearSearch();
      updateUrl({ ...noFilters, page: defaultFilters.page });
    },
    resetAll: () => {
      clearSearch();
      updateUrl({ ...noFilters, ...defaultFilters });
    },
  };
}
