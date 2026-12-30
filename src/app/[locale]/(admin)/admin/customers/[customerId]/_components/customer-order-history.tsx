import { cn } from "cn";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAdminCustomerOrders } from "@/features/admin-customers/_hooks/use-admin-customer";
import { defaultFilters, getOrderHref } from "@/features/admin-orders/_utils/orders-filters.utils";
import { Link } from "@/i18n/navigation";
import { DataTablePagination } from "@/shared/components/data-table/data-table-pagination";
import { OrderSection } from "../../../orders/[orderId]/_components/order-section";
import { useOrderFormat } from "../../../orders/[orderId]/_hooks/use-order-format";
import { movePagination } from "../../../orders/_utils/orders-table.utils";
import type { CustomerOrderHistoryProps } from "../_types/customer-details.types";

export function CustomerOrderHistory({
  userId,
  customerId,
  ...settings
}: CustomerOrderHistoryProps) {
  const t = useTranslations("Admin.Customers.Details.Orders");
  const tStatus = useTranslations("OrderStatus");
  const tTable = useTranslations("DataTable");
  const format = useOrderFormat(settings);
  const [page, setPage] = useState(1);
  const { data, isPending, isError, isFetching, isPlaceholderData, refetch } =
    useAdminCustomerOrders(userId, customerId, page);
  const orders = data?.data;
  const pagination = data?.pagination;

  return (
    <OrderSection title={t("title")}>
      {isPending && (
        <div className="flex flex-col gap-3">
          <p role="status" className="sr-only">
            {t("loading")}
          </p>
          {Array.from({ length: 3 }, (_, row) => (
            <div key={row} className="flex h-5 items-center justify-between">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-4 w-24" />
            </div>
          ))}
        </div>
      )}

      {/* Only this part fails, the rest of the profile stays */}
      {isError && (
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <p role="alert" className="text-destructive">
            {t("error")}
          </p>
          <Button variant="outline" loading={isFetching} onClick={() => refetch()}>
            {tTable("retry")}
          </Button>
        </div>
      )}

      {orders?.length === 0 && (
        <p className="text-muted-foreground">{t(pagination?.total ? "emptyPage" : "empty")}</p>
      )}

      {orders && orders.length > 0 && (
        <ul
          aria-busy={isFetching}
          className={cn("flex flex-col gap-1", isPlaceholderData && "opacity-60")}
        >
          {orders.map((order) => (
            <li key={order.id}>
              <Link
                href={getOrderHref(order.id, defaultFilters)}
                className="-mx-2 flex flex-wrap items-center justify-between gap-x-6 rounded-md px-2 py-1 outline-none hover:bg-cream focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="text-muted-foreground">
                  <span dir="ltr">#{order.number}</span> · {tStatus(order.status)}
                </span>
                <span className="font-bold">{format.day(order.createdAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {pagination && (pagination.totalPages > 1 || page > 1) && (
        <div className="mt-4">
          <DataTablePagination
            pagination={isPlaceholderData ? movePagination(pagination, page) : pagination}
            onPageChange={setPage}
          />
        </div>
      )}
    </OrderSection>
  );
}
