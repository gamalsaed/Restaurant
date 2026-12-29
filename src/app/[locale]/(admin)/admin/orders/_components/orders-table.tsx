import { useTranslations } from "next-intl";
import { DataTable } from "@/shared/components/data-table/data-table";
import type { OrdersTableProps } from "../_types/orders-table.types";
import { useOrdersColumns } from "./orders-columns";

export function OrdersTable({
  orders,
  pagination,
  onPageChange,
  sorting,
  onSortingChange,
  hasActiveFilters,
  isLoading,
  isFetching,
  isError,
  onRetry,
  ...columnsOptions
}: OrdersTableProps) {
  const t = useTranslations("Admin.Orders.Table");
  const columns = useOrdersColumns(columnsOptions);

  function getEmptyMessage() {
    // An old link, or the list got shorter. "Previous" goes to the last page
    if (pagination && pagination.total > 0) return t("emptyPage");
    return t(hasActiveFilters ? "noMatches" : "noOrders");
  }

  return (
    <DataTable
      label={t("label")}
      data={orders}
      columns={columns}
      getRowId={(order) => order.id}
      pagination={pagination}
      onPageChange={onPageChange}
      sorting={sorting}
      onSortingChange={onSortingChange}
      isLoading={isLoading}
      isFetching={isFetching}
      isError={isError}
      errorMessage={t("error")}
      onRetry={onRetry}
      emptyMessage={getEmptyMessage()}
    />
  );
}
