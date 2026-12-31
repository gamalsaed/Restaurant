import { useQueryStates } from "nuqs";
import { useEffect, useMemo, useState } from "react";
import { maxSearchLength } from "@/features/admin-orders/_schemas/admin-orders.schema";
import type { AdminProductsQuery } from "@/shared/_schemas/admin-products.schema";
import {
  parseSearch,
  productsUrlParsers,
  type ProductsUrlState,
  toProductsQuery,
} from "../_utils/products.utils";

const searchDelay = 400;

// Call it once per page and pass the values down, because each call has its own search text.
// urlKeys: other names in the link, for a page that also carries the menu's filters
export function useProductsFilters(urlKeys?: Record<keyof ProductsUrlState, string>) {
  // Back should undo a filter or a page change, so they are pushed
  const [url, setUrl] = useQueryStates(productsUrlParsers, { history: "push", urlKeys });

  // Not in the URL, the same as the orders list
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

  // Every filter starts again from the first page
  const updateList = (changes: Partial<ProductsUrlState>) => void setUrl({ ...changes, page: null });

  const filters = useMemo(() => toProductsQuery(url, search), [url, search]);

  return {
    url,
    filters,
    searchInput,
    setSearchInput: (value: string) => setInput(value.slice(0, maxSearchLength)),
    // The old category may have nothing of the new type
    setType: (type: AdminProductsQuery["type"]) => updateList({ type: type ?? null, categoryId: null }),
    setCategoryId: (id: string | undefined) => updateList({ categoryId: id ?? null }),
    setAvailability: (availability: AdminProductsQuery["availability"]) =>
      updateList({ availability: availability ?? null }),
    setPage: (page: number) => void setUrl({ page }),
    hasActiveFilters: Boolean(filters.search || filters.categoryId || filters.availability),
    clearFilters: () => {
      setInput("");
      setSearch(undefined);
      updateList({ categoryId: null, availability: null });
    },
  };
}
