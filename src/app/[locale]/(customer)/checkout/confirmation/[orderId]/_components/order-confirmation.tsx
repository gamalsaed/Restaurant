import { ArrowUpRight, Check, CircleAlert, Contrast, Minus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import type { CustomerOrderDetails } from "@/shared/_types/customer-order.types";
import { SavedOrderCards } from "@/shared/components/saved-order-cards";

// The same icons as the status badge
const looks = {
  PENDING: { Icon: Check, tone: "bg-success-surface text-success" },
  IN_PROGRESS: { Icon: Contrast, tone: "bg-cream text-secondary-foreground" },
  OUT_FOR_DELIVERY: { Icon: ArrowUpRight, tone: "bg-info-surface text-info" },
  DELIVERED: { Icon: Check, tone: "bg-success-surface text-success" },
  FAILED_DELIVERY: { Icon: CircleAlert, tone: "bg-error-surface text-destructive" },
  REJECTED: { Icon: X, tone: "bg-error-surface text-destructive" },
  CANCELLED: { Icon: Minus, tone: "bg-muted text-muted-foreground" },
} as const;

export function OrderConfirmation({
  order,
  timeZone,
}: {
  order: CustomerOrderDetails;
  timeZone: string;
}) {
  const t = useTranslations("OrderConfirmationPage");
  const tStatus = useTranslations("OrderStatus");
  const { Icon, tone } = looks[order.status];
  const isPending = order.status === "PENDING";

  return (
    // justify-end keeps the free space before the cards, as in the design
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-end lg:gap-6">
      <Card className="items-center gap-3.5 px-4 py-6 text-center md:px-9 md:py-9 lg:min-w-0 lg:max-w-180 lg:flex-1">
        <div className={`flex size-13 items-center justify-center rounded-xl ${tone}`}>
          <Icon aria-hidden="true" className="size-6" />
        </div>
        <h1 className="text-[28px] leading-10.25 font-black md:text-[40px] md:leading-14.5">
          {/* The page can be opened again later, when the order has moved on */}
          {isPending ? t("title") : t("status", { status: tStatus(order.status) })}
        </h1>
        <p className="text-[15px] leading-5.5 text-muted-foreground">
          {t.rich("orderNumber", {
            number: String(order.number),
            bdi: (chunks) => (
              <bdi dir="ltr" className="whitespace-nowrap">
                {chunks}
              </bdi>
            ),
          })}
          {isPending && (
            <>
              <span aria-hidden="true"> • </span>
              {t("waiting")}
            </>
          )}
        </p>
        <Link href={`/orders/${encodeURIComponent(order.id)}/tracking`} className={buttonVariants()}>
          {t("track")}
        </Link>
        <Link
          href={`/account/orders/${order.number}`}
          className={buttonVariants({ variant: "outline" })}
        >
          {t("viewDetails")}
        </Link>
        <Link href="/menu" className={buttonVariants({ variant: "outline" })}>
          {t("backToMenu")}
        </Link>
      </Card>

      <SavedOrderCards order={order} timeZone={timeZone} />
    </div>
  );
}
