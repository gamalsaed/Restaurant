import { useId } from "react";
import { useDroppable } from "@dnd-kit/core";
import { cn } from "cn";
import { Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { OrderStatusBadge } from "@/shared/components/order-status-badge";
import type { OrdersColumnProps } from "../_types/operations-board.types";
import { getOrderTransition, getWaitingTripId } from "../_utils/board-transitions.utils";
import { columnClassName } from "../_utils/operations-board.utils";
import { DraggableOrderCard } from "./draggable-order-card";
import { OrderCard } from "./order-card";

export function OrdersColumn({
  status,
  orders,
  dragged,
  canProcess,
  onGo,
  ...settings
}: OrdersColumnProps) {
  const t = useTranslations("Admin.Board");
  const tDispatch = useTranslations("Admin.Orders.Dispatch");
  const headingId = useId();
  const transition = dragged && getOrderTransition(dragged, canProcess);
  const isTarget = transition?.to === status;
  // A column that doesn't take the order is turned off, so nothing can be dropped on it
  const { setNodeRef, isOver } = useDroppable({ id: status, disabled: !isTarget });

  return (
    <section
      ref={setNodeRef}
      aria-labelledby={headingId}
      className={cn(
        columnClassName,
        "relative transition-[opacity,background-color,border-color,box-shadow] motion-reduce:transition-none",
        dragged && !isTarget && dragged.status !== status && "opacity-60",
        isTarget && "border-sand inset-ring-1 inset-ring-sand",
        isOver && "border-burnt-orange bg-cream/60 inset-ring-burnt-orange",
      )}
    >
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
      {/* Over the list and not in it, so no card moves. Screen readers hear it from dnd-kit */}
      {isOver && transition && (
        <p
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-3 top-13 z-10 rounded-xl border-2 border-dashed border-burnt-orange bg-card px-3 py-6 text-center text-[13px] font-bold text-primary-hover"
        >
          {t(`dnd.drop.${transition.action}`)}
        </p>
      )}
      {orders.length ? (
        <ul className="board-scrollbar mt-3 -me-1.5 flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pe-1.5">
          {orders.map((order) => (
            <li key={order.id} className="relative">
              {getOrderTransition(order, canProcess) ? (
                <DraggableOrderCard order={order} {...settings} />
              ) : (
                <OrderCard order={order} {...settings} />
              )}
              {/* Beside the card and not in it, so a press on it can't open the order or drag it */}
              {canProcess && getWaitingTripId(order) && (
                <Button
                  size="sm"
                  className="absolute end-3 bottom-3 h-8 min-w-0 touch-manipulation"
                  aria-label={tDispatch("goLabel", { name: order.driver?.name ?? "" })}
                  onClick={(event) => onGo(order, event.currentTarget)}
                >
                  <Send aria-hidden="true" className="rtl:-scale-x-100" />
                  {tDispatch("go")}
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-8 text-center text-[13px] text-muted-foreground">{t("emptyColumn")}</p>
      )}
    </section>
  );
}
