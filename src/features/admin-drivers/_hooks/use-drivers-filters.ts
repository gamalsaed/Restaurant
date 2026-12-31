import { useQueryStates } from "nuqs";
import { useEffect, useMemo, useState } from "react";
import type { AccountStatus } from "@/features/admin-customers/_types/admin-customers.types";
import { searchDelay } from "@/features/admin-orders/_hooks/use-orders-filters";
import { maxSearchLength } from "@/features/admin-orders/_schemas/admin-orders.schema";
import {
  driversUrlParsers,
  parseSearch,
  toAdminDriversQuery,
} from "../_utils/drivers-filters.utils";

// Call it once per page and pass the values down, because each call has its own search text
export function useDriversFilters() {
  // Back should undo a filter or a page change, so they are pushed
  const [url, setUrl] = useQueryStates(driversUrlParsers, { history: "push" });

  const [searchInput, setInput] = useState("");
  const [search, setSearch] = useState<string>();
  const typedSearch = parseSearch(searchInput);

  useEffect(() => {
    if (typedSearch === search) return;
    // Nothing to wait for when the search is cleared
    const timeout = setTimeout(
      () => {
        // Both land in one render, so the old search never loads with the new page
        setSearch(typedSearch);
        void setUrl({ page: null }, { history: "replace" });
      },
      typedSearch ? searchDelay : 0,
    );
    return () => clearTimeout(timeout);
  }, [typedSearch, search, setUrl]);

  const filters = useMemo(() => toAdminDriversQuery(url, search), [url, search]);

  return {
    filters,
    searchInput,
    setSearchInput: (value: string) => setInput(value.slice(0, maxSearchLength)),
    // undefined means all of them. A new filter starts from the first page
    setStatus: (status: AccountStatus | undefined) => {
      // Choosing the same value again shouldn't add a step to the browser history
      if (status !== filters.status) void setUrl({ status: status ?? null, page: null });
    },
    setPage: (page: number) => void setUrl({ page }),
    hasActiveFilters: Boolean(filters.search || filters.status),
    clearFilters: () => {
      setInput("");
      setSearch(undefined);
      // With only a search there is nothing to change in the URL
      if (url.status || url.page > 1) void setUrl({ status: null, page: null });
    },
  };
}
