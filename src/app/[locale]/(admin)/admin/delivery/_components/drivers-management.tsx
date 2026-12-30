"use client";

import { useAdminDrivers } from "@/features/admin-drivers/_hooks/use-admin-drivers";
import { useDriversFilters } from "@/features/admin-drivers/_hooks/use-drivers-filters";
import { AccountFilters } from "../../../_components/account-filters";
import { movePagination } from "../../orders/_utils/orders-table.utils";
import type { DriversManagementProps } from "../_types/drivers.types";
import { DriverStatistics } from "./driver-statistics";
import { DriversTable } from "./drivers-table";

export function DriversManagement({ userId, timeZone }: DriversManagementProps) {
  const { filters, setPage, ...filtersProps } = useDriversFilters();
  const drivers = useAdminDrivers(userId, filters);

  // Rows of another search or filter must not pass for this one
  const isOtherList = Boolean(drivers.data?.isOtherList);
  const list = isOtherList ? undefined : drivers.data;
  const pagination = list?.pagination;

  return (
    <div className="flex flex-col gap-4">
      <DriverStatistics
        statistics={drivers.data?.statistics}
        isError={drivers.isError}
        timeZone={timeZone}
      />
      <AccountFilters
        namespace="Admin.Drivers.Filters"
        status={filters.status}
        {...filtersProps}
      />
      <DriversTable
        drivers={list?.data}
        pagination={
          pagination && drivers.isPlaceholderData
            ? movePagination(pagination, filters.page)
            : pagination
        }
        onPageChange={setPage}
        filters={filters}
        // Not isLoading, that one is false while the computer is offline
        isLoading={drivers.isPending || isOtherList}
        // A quiet refresh in the background shouldn't fade the rows
        isFetching={drivers.isFetching && (drivers.isPlaceholderData || drivers.isError)}
        isError={drivers.isError}
        onRetry={drivers.refetch}
      />
    </div>
  );
}
