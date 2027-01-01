import { OrderPreview } from "./order-preview";
import { useMemo } from "react";
import { createColumnHelper } from "@tanstack/react-table";
import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { AdminOrderListItem } from "@/features/admin-orders/_types/admin-orders.types";
import type { DataTableFeatures } from "@/shared/_types/data-table.types";
import type { OrdersColumnsOptions } from "../_types/orders-table.types";
import { getPriceFormat } from "../_utils/orders-table.utils";
import { OrderStatusBadge } from "./order-status-badge";

const column = createColumnHelper<DataTableFeatures, AdminOrderListItem>();

// Cut when it's too long, the title shows all of it
function LongText({ children, className }: { children: string; className: string }) {
  return (
    <bdi title={children} className={`inline-block truncate align-middle ${className}`}>
      {children}
    </bdi>
  );
}

// Only the ids the API can sort by have enableSorting
export function useOrdersColumns({ timeZone, currency, onViewOrder, userId }: OrdersColumnsOptions) {
  const t = useTranslations("Admin.Orders.Table");
  const format = useFormatter();

  return useMemo(
    () =>
      column.columns([
        column.accessor("number", {
          header: t("number"),
          enableSorting: true,
          meta: { className: "w-[8%]" },
          cell: ({ getValue }) => (
            <span dir="ltr" className="font-bold">
              #{getValue()}
            </span>
          ),
        }),
        column.accessor("customerName", {
          header: t("customer"),
          meta: { className: "w-[9%]" },
          cell: ({ getValue }) => <LongText className="max-w-34">{getValue()}</LongText>,
        }),
        column.accessor("customerPhone", {
          header: t("phone"),
          meta: { className: "w-[9%]" },
          cell: ({ getValue }) => <span dir="ltr">{getValue()}</span>,
        }),
        column.accessor("total", {
          header: t("total"),
          enableSorting: true,
          meta: { className: "w-[7%]" },
          cell: ({ getValue }) => {
            const total = Number(getValue());
            return t("price", {
              amount: format.number(total, getPriceFormat(total)),
              currency,
            });
          },
        }),
        column.accessor("paymentMethod", {
          header: t("payment"),
          meta: { className: "w-[6%]" },
          cell: ({ getValue }) => t(`paymentMethods.${getValue()}`),
        }),
        column.accessor("deliveryAddress", {
          header: t("address"),
          meta: { className: "w-[12%]" },
          cell: ({ getValue }) => {
            const address = getValue();
            return address ? <LongText className="max-w-42">{address}</LongText> : "—";
          },
        }),
        column.accessor((order) => order.driver?.name, {
          id: "driver",
          header: t("driver"),
          meta: { className: "w-[10%]" },
          cell: ({ getValue }) => {
            const name = getValue();
            return name ? <LongText className="max-w-34">{name}</LongText> : "—";
          },
        }),
        column.accessor("status", {
          header: t("status"),
          meta: { className: "w-[12%]" },
          cell: ({ getValue }) => <OrderStatusBadge status={getValue()} />,
        }),
        column.accessor("createdAt", {
          header: t("createdAt"),
          enableSorting: true,
          meta: { className: "w-[8%]" },
          cell: ({ getValue }) => {
            const date = new Date(getValue());
            const fullDate = format.dateTime(date, {
              dateStyle: "full",
              timeStyle: "short",
              timeZone,
              numberingSystem: "latn",
            });
            return (
              <time dateTime={getValue()} title={fullDate}>
                <span aria-hidden="true" dir="ltr">
                  {format.dateTime(date, {
                    hour: "2-digit",
                    minute: "2-digit",
                    hourCycle: "h23",
                    timeZone,
                    numberingSystem: "latn",
                  })}
                </span>
                <span className="sr-only">{fullDate}</span>
              </time>
            );
          },
        }),
        column.display({
          id: "actions",
          header: t("actions"),
          cell: ({ row: { original: order } }) => (
            <span className="flex flex-wrap gap-1" title={onViewOrder ? undefined : t("viewUnavailable")}>
              <Button
                variant="outline"
                className="h-9 min-w-0 px-3 text-xs"
                disabled={!onViewOrder}
                aria-label={t("viewOrder", { number: String(order.number) })}
                onClick={() => onViewOrder?.(order.id)}
              >
                {t("view")}
              </Button>
              {userId && onViewOrder && (
                <OrderPreview userId={userId} orderId={order.id} number={order.number}
                  timeZone={timeZone} currency={currency} onView={onViewOrder} />
              )}
              {!onViewOrder && <span className="sr-only">{t("viewUnavailable")}</span>}
            </span>
          ),
        }),
      ]),
    [t, format, timeZone, currency, onViewOrder, userId],
  );
}
