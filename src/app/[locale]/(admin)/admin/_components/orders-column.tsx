import { useId } from "react";
import { useTranslations } from "next-intl";
import { OrderStatusBadge } from "@/shared/components/order-status-badge";
import type { OrdersColumnProps } from "../_types/operations-board.types";
import { columnClassName } from "../_utils/operations-board.utils";
import { OrderCard } from "./order-card";

export function OrdersColumn({ status, orders, ...settings }: OrdersColumnProps) {
  const t = useTranslations("Admin.Board");
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className={columnClassName}>
      <div className="flex items-center justify-between gap-2">
        <h2 id={headingId}>
          {/* The design puts the icon after the text */}
          <OrderStatusBadge status={status} className="flex-row-reverse" />
        </h2>
        <p className="text-xs font-bold text-muted-foreground">
          <span aria-hidden="true">{orders.length}</span>
          <span className="sr-only">{t("count", { count: orders.length })}</span>
        </p>
      </div>
      {orders.length ? (
        <ul className="board-scrollbar mt-3 -me-1.5 flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pe-1.5">
          {orders.map((order) => (
            <OrderCard key={order.id} order={order} {...settings} />
          ))}
        </ul>
      ) : (
        <p className="mt-8 text-center text-[13px] text-muted-foreground">{t("emptyColumn")}</p>
      )}
    </section>
  );
}
