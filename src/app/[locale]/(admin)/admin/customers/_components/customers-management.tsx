"use client";

import { serializeAdminCustomersQuery } from "@/features/admin-customers/_utils/admin-customers-query.utils";
import { PageExport } from "../../_components/page-export";

import { useAdminCustomers } from "@/features/admin-customers/_hooks/use-admin-customers";
import { useCustomersFilters } from "@/features/admin-customers/_hooks/use-customers-filters";
import { AccountFilters } from "../../../_components/account-filters";
import { movePagination } from "../../orders/_utils/orders-table.utils";
import type { CustomersManagementProps } from "../_types/customers.types";
import { CustomerStatistics } from "./customer-statistics";
import { CustomersTable } from "./customers-table";

export function CustomersManagement({ canExport, userId, timeZone }: CustomersManagementProps) {
  const { filters, setPage, ...filtersProps } = useCustomersFilters();
  const customers = useAdminCustomers(userId, filters);

  // Rows of another search or filter must not pass for this one
  const isOtherList = Boolean(customers.data?.isOtherList);
  const list = isOtherList ? undefined : customers.data;
  const pagination = list?.pagination;

  return (
    <div className="flex flex-col gap-4">
      <CustomerStatistics
        statistics={customers.data?.statistics}
        isError={customers.isError}
        timeZone={timeZone}
      />
      <AccountFilters
        namespace="Admin.Customers.Filters"
        status={filters.status}
        {...filtersProps}
      />
      {canExport && !customers.isError && !customers.isPlaceholderData && !!list?.data.length && (
        <PageExport kind="customers" query={serializeAdminCustomersQuery(filters)} />
      )}
      <CustomersTable
        customers={list?.data}
        pagination={
          pagination && customers.isPlaceholderData
            ? movePagination(pagination, filters.page)
            : pagination
        }
        onPageChange={setPage}
        hasActiveFilters={filtersProps.hasActiveFilters}
        filters={filters}
        // Not isLoading, that one is false while the computer is offline
        isLoading={customers.isPending || isOtherList}
        // A quiet refresh in the background shouldn't fade the rows
        isFetching={customers.isFetching && (customers.isPlaceholderData || customers.isError)}
        isError={customers.isError}
        onRetry={customers.refetch}
        timeZone={timeZone}
      />
    </div>
  );
}
