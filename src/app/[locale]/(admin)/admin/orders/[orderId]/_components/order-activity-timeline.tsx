import { useTranslations } from "next-intl";
import { useOrderFormat } from "../_hooks/use-order-format";
import type { OrderSectionProps } from "../_types/order-details.types";
import { OrderSection } from "./order-section";

// An event doesn't say which driver it was about, so no driver is named here.
// "By" is who did it, like the admin who assigned the driver
export function OrderActivityTimeline({ order, ...settings }: OrderSectionProps) {
  const t = useTranslations("Admin.Orders.Details.Activity");
  const format = useOrderFormat(settings);

  return (
    <OrderSection title={t("title")}>
      {order.events.length === 0 && <p className="text-muted-foreground">{t("empty")}</p>}
      <ol className="flex flex-col gap-3 text-[13px]">
        {order.events.map(({ id, action, fromStatus, actor, reason, createdAt }) => {
          // Changing the driver on the way is saved like trying again after a failure.
          // The status before it tells them apart
          const isDriverChange = action === "REASSIGNED" && fromStatus === "OUT_FOR_DELIVERY";
          const day = format.day(createdAt);
          const fullDate = format.dateTime(createdAt);
          return (
            <li key={id} className="flex justify-between gap-4">
              <div className="min-w-0 wrap-anywhere">
                <p className="font-bold">
                  {t(`actions.${isDriverChange ? "DRIVER_CHANGED" : action}`)}
                </p>
                {actor && (
                  <p className="text-xs text-muted-foreground">{t("by", { name: actor.name })}</p>
                )}
                {reason && (
                  <p className="text-xs text-muted-foreground">{t("reason", { reason })}</p>
                )}
              </div>
              <time dateTime={createdAt} title={fullDate} className="shrink-0 text-end">
                <span aria-hidden="true">
                  <span dir="ltr" className="text-muted-foreground">
                    {format.time(createdAt)}
                  </span>
                  {/* The page already shows the day the order was made */}
                  {day !== format.day(order.createdAt) && (
                    <span className="block text-xs text-muted-foreground">{day}</span>
                  )}
                </span>
                <span className="sr-only">{fullDate}</span>
              </time>
            </li>
          );
        })}
      </ol>
    </OrderSection>
  );
}
