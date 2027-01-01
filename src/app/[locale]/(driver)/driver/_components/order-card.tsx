import { MapPin, Navigation, Phone, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Link } from "@/i18n/navigation";
import type { DriverOrderCard } from "@/shared/_types/driver-orders.types";
import { OrderStatusBadge } from "@/shared/components/order-status-badge";
import { useDriverFormat } from "../../_hooks/use-driver-format";
import type { DriverFormat } from "../../_types/driver.types";
import { getDirectionsUrl } from "../../_utils/driver.utils";

export function OrderCard({ order, ...settings }: DriverFormat & { order: DriverOrderCard }) {
  const t = useTranslations("Driver");
  const format = useDriverFormat(settings);
  const { address } = order;

  return (
    <Card className="h-full gap-3.5 px-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">
          <bdi>#B-{order.orderNumber}</bdi>
        </h2>
        <OrderStatusBadge status="OUT_FOR_DELIVERY" />
      </div>
      <div className="flex items-start gap-2.5">
        <UserRound aria-hidden="true" className="mt-0.5 size-4.5 shrink-0 text-primary" />
        <div className="min-w-0">
          <p className="font-bold wrap-anywhere">{order.customerName}</p>
          <p className="text-muted-foreground">
            <bdi dir="ltr">{order.customerPhone}</bdi>
          </p>
        </div>
      </div>
      <div className="flex items-start gap-2.5">
        <MapPin aria-hidden="true" className="mt-0.5 size-4.5 shrink-0 text-primary" />
        <div className="min-w-0 wrap-anywhere">
          {address ? (
            <>
              {address.zoneName && <p className="font-bold">{address.zoneName}</p>}
              <p className="line-clamp-2 text-muted-foreground">
                <bdi>{address.formattedAddress}</bdi>
              </p>
              {address.landmark && (
                <p className="text-muted-foreground">
                  <bdi>{address.landmark}</bdi>
                </p>
              )}
            </>
          ) : (
            <p className="text-muted-foreground">{t("details.noAddress")}</p>
          )}
        </div>
      </div>
      <Separator />
      <dl className="mt-auto grid grid-cols-2 gap-3">
        <div>
          <dt className="text-xs text-muted-foreground">{t("home.toCollect")}</dt>
          <dd className="text-lg font-bold text-primary">{format.price(order.cashToCollect)}</dd>
          <dd className="text-xs text-muted-foreground">{t(`home.payment.${order.paymentStatus}`)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{t("home.assignedAt")}</dt>
          <dd className="text-lg font-bold">{format.time(order.assignedAt)}</dd>
        </div>
      </dl>
      <div className="flex gap-2.5">
        <a
          href={`tel:${order.customerPhone}`}
          className={buttonVariants({ variant: "outline", className: "min-w-0 flex-1" })}
        >
          <Phone aria-hidden="true" className="text-primary" />
          {t("home.call")}
          <span className="sr-only">
            <bdi>#B-{order.orderNumber}</bdi>
          </span>
        </a>
        {address && (
          <a
            href={getDirectionsUrl(address.latitude, address.longitude)}
            target="_blank"
            rel="noreferrer"
            className={buttonVariants({ variant: "outline", className: "min-w-0 flex-1" })}
          >
            <Navigation aria-hidden="true" className="text-primary" />
            {t("home.map")}
            <span className="sr-only">
              <bdi>#B-{order.orderNumber}</bdi>
            </span>
          </a>
        )}
      </div>
      <Link
        href={`/driver/orders/${encodeURIComponent(order.attemptId)}`}
        className={buttonVariants({ className: "w-full" })}
      >
        {t("home.open")}
        <span className="sr-only">
          <bdi>#B-{order.orderNumber}</bdi>
        </span>
      </Link>
    </Card>
  );
}
