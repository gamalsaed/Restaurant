"use client";

import { PendingOrderAlert } from "../../_components/pending-order-alert";
import { serializeAdminOrdersQuery } from "@/features/admin-orders/_utils/admin-orders-query.utils";
import { PageExport } from "../../_components/page-export";

import { useCallback } from "react";
import { useAdminOrders } from "@/features/admin-orders/_hooks/use-admin-orders";
import { useDeliveryOptions } from "@/features/admin-orders/_hooks/use-delivery-options";
import { useOrdersFilters } from "@/features/admin-orders/_hooks/use-orders-filters";
import { getOrderHref } from "@/features/admin-orders/_utils/orders-filters.utils";
import { useRouter } from "@/i18n/navigation";
import type { OrdersManagementProps } from "../_types/orders-filters.types";
import { movePagination } from "../_utils/orders-table.utils";
import { OrdersFilters } from "./orders-filters";
import { OrdersTable } from "./orders-table";
import { OrdersToolbar } from "./orders-toolbar";

export function OrdersManagement({ canExport, userId, timeZone, currency }: OrdersManagementProps) {
  const {
    filters,
    searchInput,
    setSearchInput,
    setStatus,
    setDate,
    setBuyer,
    setDriverId,
    setPage,
    sorting,
    setSorting,
    hasActiveFilters,
    clearFilters,
  } = useOrdersFilters();
  const orders = useAdminOrders({ userId, filters });
  const deliveryOptions = useDeliveryOptions(userId);

  // The same function between renders, or the table builds its columns again on every key press
  const router = useRouter();
  const viewOrder = useCallback(
    (orderId: string) => router.push(getOrderHref(orderId, filters)),
    [router, filters],
  );

  const pagination = orders.data?.pagination;

  return (
    <div className="flex flex-col gap-4">
      <PendingOrderAlert userId={userId} />
      <OrdersFilters
        filters={filters}
        searchInput={searchInput}
        setSearchInput={setSearchInput}
        setStatus={setStatus}
        setDate={setDate}
        setBuyer={setBuyer}
        setDriverId={setDriverId}
        hasActiveFilters={hasActiveFilters}
        clearFilters={clearFilters}
        timeZone={timeZone}
        drivers={deliveryOptions.data?.data}
        isDriversError={deliveryOptions.isError}
        onDriversRetry={deliveryOptions.refetch}
      />
      <OrdersToolbar
        total={pagination?.total}
        isLoading={orders.isPending}
        sorting={sorting}
        onSortingChange={setSorting}
      />
      {canExport && !orders.isError && !orders.isPlaceholderData && !!orders.data?.data.length && (
        <PageExport kind="orders" query={serializeAdminOrdersQuery(filters)} />
      )}
      <OrdersTable
        orders={orders.data?.data}
        pagination={
          pagination && orders.isPlaceholderData
            ? movePagination(pagination, filters.page)
            : pagination
        }
        onPageChange={setPage}
        sorting={sorting}
        onSortingChange={setSorting}
        hasActiveFilters={hasActiveFilters}
        // Not isLoading, that one is false while the computer is offline
        isLoading={orders.isPending}
        isFetching={orders.isFetching && (orders.isPlaceholderData || orders.isError)}
        isError={orders.isError}
        onRetry={orders.refetch}
        timeZone={timeZone}
        currency={currency}
        userId={userId}
        onViewOrder={viewOrder}
      />
    </div>
  );
}
