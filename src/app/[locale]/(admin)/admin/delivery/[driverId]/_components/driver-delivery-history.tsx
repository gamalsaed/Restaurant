import { cn } from "cn";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAdminDriverHistory } from "@/features/admin-drivers/_hooks/use-admin-driver";
import { defaultFilters, getOrderHref } from "@/features/admin-orders/_utils/orders-filters.utils";
import { Link } from "@/i18n/navigation";
import { DataTablePagination } from "@/shared/components/data-table/data-table-pagination";
import { OrderSection } from "../../../orders/[orderId]/_components/order-section";
import { useOrderFormat } from "../../../orders/[orderId]/_hooks/use-order-format";
import { movePagination } from "../../../orders/_utils/orders-table.utils";
import type { DriverDeliveryHistoryProps } from "../_types/driver-details.types";

export function DriverDeliveryHistory({
  userId,
  driverId,
  ...settings
}: DriverDeliveryHistoryProps) {
  const t = useTranslations("Admin.Drivers.Details.History");
  const tFailure = useTranslations("Admin.Orders.Details.failureReasons");
  const tTable = useTranslations("DataTable");
  const format = useOrderFormat(settings);
  const [page, setPage] = useState(1);
  const { data, isPending, isError, isFetching, isPlaceholderData, refetch } =
    useAdminDriverHistory(userId, driverId, page);
  const attempts = data?.data;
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

      {attempts?.length === 0 && (
        <p className="text-muted-foreground">{t(pagination?.total ? "emptyPage" : "empty")}</p>
      )}

      {attempts && attempts.length > 0 && (
        <ul
          aria-busy={isFetching}
          className={cn("flex flex-col gap-1", isPlaceholderData && "opacity-60")}
        >
          {attempts.map((attempt) => {
            // Only what there is to say about this try
            const details = [
              attempt.attemptNumber > 1 && t("attempt", { number: String(attempt.attemptNumber) }),
              attempt.failureReason && tFailure(attempt.failureReason),
              attempt.resolution && t(`resolution.${attempt.resolution}`),
            ].filter(Boolean);

            return (
              <li key={attempt.attemptId}>
                <Link
                  href={getOrderHref(attempt.orderId, defaultFilters)}
                  className="-mx-2 block rounded-md px-2 py-1 outline-none hover:bg-cream focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="flex flex-wrap items-center justify-between gap-x-6">
                    <span className="text-muted-foreground">
                      <span dir="ltr">#{attempt.orderNumber}</span> ·{" "}
                      {t(`status.${attempt.attemptStatus}`)}
                    </span>
                    {/* When it was given to the driver */}
                    <time
                      dateTime={attempt.assignedAt}
                      title={format.dateTime(attempt.assignedAt)}
                      className="font-bold"
                    >
                      {format.day(attempt.assignedAt)}
                    </time>
                  </span>
                  {details.length > 0 && (
                    <span className="block text-xs text-muted-foreground wrap-anywhere">
                      {details.join(" · ")}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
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
