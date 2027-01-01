import { useEffect, useState } from "react";
import { useDriverOptions } from "@/features/admin-orders/_hooks/use-driver-options";
import { searchDelay } from "@/features/admin-orders/_hooks/use-orders-filters";
import { maxSearchLength } from "@/features/admin-orders/_schemas/admin-orders.schema";
import { parseSearch } from "@/features/admin-orders/_utils/orders-filters.utils";
import type { DriverPickerOptions } from "../_types/driver-dialog.types";
import { canConfirmDriver, getSelectedDriver } from "../_utils/driver-dialog.utils";

const driversPerPage = 5;

// The search, the page and the choice live here, so they are gone when the dialog closes
export function useDriverPicker({ userId, orderId, refusal }: DriverPickerOptions) {
  const [searchInput, setInput] = useState("");
  const [search, setSearch] = useState<string>();
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [wasDropped, setWasDropped] = useState(false);
  const [seenRefusal, setSeenRefusal] = useState(refusal);
  const typedSearch = parseSearch(searchInput);

  const query = useDriverOptions({ userId, orderId, query: { search, page, limit: driversPerPage } });
  const drivers = query.data?.data ?? [];
  const pagination = query.data?.pagination;

  const isWaiting = typedSearch !== search || query.isPlaceholderData;
  const isFresh = query.isSuccess && !query.isFetching && !isWaiting;
  const selected = getSelectedDriver(drivers, selectedId);

  useEffect(() => {
    if (typedSearch === search) return;
    const timeout = setTimeout(() => {
      setSearch(typedSearch);
      setPage(1);
    }, searchDelay);
    return () => clearTimeout(timeout);
  }, [typedSearch, search]);

  // The new list says this driver can't take it anymore
  if (selectedId && isFresh && !selected) {
    setSelectedId(null);
    setWasDropped(true);
  }
  // The server just refused this driver, so don't leave them chosen
  if (refusal !== seenRefusal) {
    setSeenRefusal(refusal);
    if (refusal) setSelectedId(null);
  }
  // The list became shorter than the page we are on
  if (isFresh && pagination && pagination.totalPages > 0 && page > pagination.totalPages) {
    setPage(pagination.totalPages);
  }

  function clearChoice() {
    setSelectedId(null);
    setWasDropped(false);
  }

  return {
    drivers,
    pagination,
    search,
    searchInput,
    selectedId,
    // The only driver that may be sent
    confirmable: canConfirmDriver(isFresh, selected) ? selected : undefined,
    wasDropped,
    isLoading: query.isPending,
    isError: query.isError,
    isFetching: query.isFetching,
    isWaiting,
    refetch: query.refetch,
    clearChoice,
    setSearchInput: (value: string) => {
      const input = value.slice(0, maxSearchLength);
      setInput(input);
      clearChoice();
      // Nothing to wait for when the search is cleared
      if (search && !parseSearch(input)) {
        setSearch(undefined);
        setPage(1);
      }
    },
    setPage: (nextPage: number) => {
      setPage(nextPage);
      clearChoice();
    },
    select: (driverId: string) => {
      setSelectedId(driverId);
      setWasDropped(false);
    },
  };
}

export type DriverPicker = ReturnType<typeof useDriverPicker>;
