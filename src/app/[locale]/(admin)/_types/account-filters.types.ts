import type { AccountStatus } from "@/features/admin-customers/_types/admin-customers.types";

export type AccountFiltersProps = {
  // Where the page's words are. Both have the same keys
  namespace: "Admin.Customers.Filters" | "Admin.Drivers.Filters";
  searchInput: string;
  setSearchInput: (value: string) => void;
  // undefined means all of them
  status: AccountStatus | undefined;
  setStatus: (status: AccountStatus | undefined) => void;
  hasActiveFilters: boolean;
  clearFilters: () => void;
};
