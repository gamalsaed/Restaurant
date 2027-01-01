import { useTranslations } from "next-intl";
import { useOrderFormat } from "../_hooks/use-order-format";
import type { OrderSectionProps } from "../_types/order-details.types";
import { DetailRow, OrderSection } from "./order-section";

export function OrderPaymentSummary({ order, ...settings }: OrderSectionProps) {
  const t = useTranslations("Admin.Orders.Details.Payment");
  const { price } = useOrderFormat(settings);
  const { driver } = order;
  // Accepted and with a driver: their trip hasn't started
  const isWaitingForTrip = order.status === "IN_PROGRESS" && driver?.attemptStatus === "ASSIGNED";

  return (
    <OrderSection title={t("title")}>
      <dl className="flex flex-col gap-3">
        <DetailRow label={t("subtotal")}>{price(order.subtotal)}</DetailRow>
        {order.couponCode && (
          <DetailRow
            label={t.rich("discount", { code: order.couponCode, bdi: (chunks) => <bdi>{chunks}</bdi> })}
          >
            <bdi>-{price(order.discount)}</bdi>
          </DetailRow>
        )}
        <DetailRow label={t("deliveryFee")}>{price(order.deliveryFee)}</DetailRow>
        <DetailRow label={<span className="font-bold text-foreground">{t("total")}</span>}>
          <span className="text-base">{price(order.total)}</span>
        </DetailRow>
        <DetailRow label={t("method")}>{t(`methods.${order.paymentMethod}`)}</DetailRow>
        <DetailRow label={t("status")}>{t(`statuses.${order.paymentStatus}`)}</DetailRow>
        <DetailRow label={t("driver")}>
          {driver ? (
            <>
              <bdi>{driver.name}</bdi>
              {driver.phone && (
                <>
                  {" · "}
                  <span dir="ltr">{driver.phone}</span>
                </>
              )}
              {/* Only one of these drivers still has the order */}
              <span className="block text-xs font-normal text-muted-foreground">
                {t(`attempts.${isWaitingForTrip ? "WAITING" : driver.attemptStatus}`)}
              </span>
            </>
          ) : (
            t("noDriver")
          )}
        </DetailRow>
      </dl>
    </OrderSection>
  );
}
