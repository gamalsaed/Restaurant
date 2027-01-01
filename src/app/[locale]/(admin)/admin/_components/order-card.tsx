import { memo } from "react";
import { cn } from "cn";
import { ChevronRight, Truck } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  defaultFilters,
  getOrderHref,
} from "@/features/admin-orders/_utils/orders-filters.utils";
import { Link } from "@/i18n/navigation";
import { useOrderFormat } from "../orders/[orderId]/_hooks/use-order-format";
import type { OrderCardProps } from "../_types/operations-board.types";
import { getWaitingTripId } from "../_utils/board-transitions.utils";

// memo, or every card draws again each time the dragged one moves
export const OrderCard = memo(function OrderCard({
  order,
  timeZone,
  currency,
  className,
  ...link
}: OrderCardProps) {
  const t = useTranslations("Admin.Board");
  const format = useOrderFormat({ timeZone, currency });
  const fullDate = format.dateTime(order.createdAt);
  const isWaiting = getWaitingTripId(order) !== undefined;
  const driver = isWaiting || order.status === "OUT_FOR_DELIVERY" ? order.driver : null;

  return (
    <Link
      {...link}
      href={getOrderHref(order.id, defaultFilters)}
      // The action dialog gives the focus back to this card
      data-order-id={order.id}
      // The browser's own link dragging would get in the way
      draggable={false}
      // The ring is inside, the column would cut an outer one
      className={cn(
        "block rounded-xl border bg-card p-3 outline-none transition-colors hover:border-sand focus-visible:inset-ring-2 focus-visible:inset-ring-ring",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span dir="ltr" className="text-[17px] leading-6 font-bold">
          #{order.number}
        </span>
        <time
          dateTime={order.createdAt}
          title={fullDate}
          className="text-xs font-bold text-muted-foreground"
        >
          <span aria-hidden="true" dir="ltr">
            {format.time(order.createdAt)}
          </span>
          <span className="sr-only">{fullDate}</span>
        </time>
      </div>
      <p className="mt-1 truncate text-base font-bold">
        <bdi>{order.customerName}</bdi>
      </p>
      <p
        title={order.deliveryAddress ?? undefined}
        className="mt-1 line-clamp-2 text-[13px] leading-5 text-muted-foreground"
      >
        <bdi>{order.deliveryAddress ?? "—"}</bdi>
      </p>
      {driver && (
        <div className="mt-2 flex flex-col items-start gap-1">
          <p className="flex max-w-full items-center gap-1.5 text-[13px] leading-5 font-bold">
            <Truck aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            <span className="sr-only">{t("driver")}</span>
            <bdi className="truncate">{driver.name}</bdi>
          </p>
          {isWaiting && <Badge variant="warning">{t("waiting")}</Badge>}
        </div>
      )}
      <p
        className={cn(
          "mt-2.5 border-t pt-2.5 text-[15px] font-bold",
          // Room for the Go button, which the column puts on this line
          isWaiting && "flex min-h-11 items-center",
        )}
      >
        {format.price(order.total)}
      </p>
      {/* Only looks like a button, the whole card is the link */}
      {order.status === "PENDING" && (
        <span className={cn(buttonVariants({ variant: "outline" }), "mt-2.5 min-w-0")}>
          <ChevronRight aria-hidden="true" className="rtl:rotate-180" />
          {t("review")}
        </span>
      )}
    </Link>
  );
});
