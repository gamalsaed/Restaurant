import { cn } from "cn";
import { ArrowUpRight, Check, CircleAlert, Clock, Contrast, Minus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ReorderButton } from "@/features/reorder/_components/reorder-button";
import { Link } from "@/i18n/navigation";
import type { CustomerOrderDetails } from "@/shared/_types/customer-order.types";
import { SavedOrderCards } from "@/shared/components/saved-order-cards";
import { TrackingStateDetails } from "./tracking-state-details";
import { TrackingTimeline } from "./tracking-timeline";

// The colors and icons of the shared status badge, this screen only words them differently
const badges = {
  PENDING: { variant: "warning", Icon: Clock },
  IN_PROGRESS: { variant: "progress", Icon: Contrast },
  OUT_FOR_DELIVERY: { variant: "info", Icon: ArrowUpRight },
  DELIVERED: { variant: "success", Icon: Check },
  FAILED_DELIVERY: { variant: "error", Icon: CircleAlert },
  REJECTED: { variant: "error", Icon: X },
  CANCELLED: { variant: "neutral", Icon: Minus },
} as const;

export function OrderTracking({
  order,
  timeZone,
}: {
  order: CustomerOrderDetails;
  timeZone: string;
}) {
  const t = useTranslations("OrderTrackingPage");
  const { variant, Icon } = badges[order.status];
  const detailsHref = `/account/orders/${order.number}`;
  const isActive = ["PENDING", "IN_PROGRESS", "OUT_FOR_DELIVERY"].includes(order.status);

  return (
    <div className="flex flex-col gap-4.5 md:gap-6">
      <header className="flex flex-col gap-4.5 md:gap-6">
        <p className="text-xs leading-4.25 font-bold text-primary">
          {t.rich("orderNumber", {
            number: String(order.number),
            bdi: (chunks) => (
              <bdi dir="ltr" className="whitespace-nowrap">
                {chunks}
              </bdi>
            ),
          })}
        </p>
        <h1 className="text-[28px] leading-10.25 font-black md:text-[40px] md:leading-14.5">
          {t(`states.${order.status}.title`)}
        </h1>
        <p className="text-[15px] leading-5.5 text-muted-foreground">
          {t(`states.${order.status}.description`)}
        </p>
        {order.stateDetails && (
          <TrackingStateDetails details={order.stateDetails} timeZone={timeZone} />
        )}
      </header>

      <div className="grid grid-cols-1 gap-4.5 lg:grid-cols-[minmax(0,68fr)_minmax(0,31fr)] lg:items-start lg:gap-6">
        <Card className="gap-3 p-4 lg:p-6">
          <div className="flex justify-end">
            {/* Long labels wrap on small phones */}
            <Badge
              variant={variant}
              className="h-auto min-h-7.25 max-w-full shrink text-center whitespace-normal"
            >
              {t(`states.${order.status}.title`)}
              <Icon aria-hidden="true" />
            </Badge>
          </div>

          <TrackingTimeline order={order} timeZone={timeZone} />

          <div className="flex flex-wrap items-center gap-2.5">
            {isActive ? (
              <Link href={detailsHref} className={buttonVariants()}>
                {t("details")}
              </Link>
            ) : (
              <>
                {order.status === "DELIVERED" && <ReorderButton orderId={order.id} />}
                <Link
                  href="/menu"
                  className={cn(
                    buttonVariants({
                      variant: order.status === "DELIVERED" ? "outline" : "default",
                    }),
                  )}
                >
                  {t("menu")}
                </Link>
                <Link href={detailsHref} className={buttonVariants({ variant: "ghost" })}>
                  {t("details")}
                </Link>
              </>
            )}
          </div>
        </Card>

        <SavedOrderCards order={order} timeZone={timeZone} moreLabel={t("more")} />
      </div>
    </div>
  );
}
