import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import type { OrderSummaryProps } from "../_types/checkout.types";
import { getOrderTotal } from "../_utils/checkout";
import { getProblem, isRetryableQuote } from "../_utils/place-order.utils";
import { PlaceOrderErrorAlert } from "./place-order-error";

export function OrderSummary({ lines, discount = "0", delivery, children }: OrderSummaryProps) {
  const t = useTranslations("CheckoutPage.summary");
  const tError = useTranslations("ErrorPage");
  const tAvailability = useTranslations("RestaurantAvailability");
  const { quote, isLoading, needsAddress, error, canRecover, onRetry } = delivery;

  // Only for the screen. The server works out what is charged
  const fee = quote ? Number(quote.deliveryFee) : null;
  const couponDiscount = Number(discount);

  return (
    <Card className="gap-3 p-4 md:p-5.5">
      <h2 className="text-[21px] leading-7.5 font-black">{t("title")}</h2>
      <dl className="flex flex-col gap-3">
        {lines.map(({ id, name, quantity, total }) => (
          <div key={id} className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{t("item", { quantity, name })}</dt>
            <dd className="shrink-0 font-bold text-secondary-foreground">
              {t("price", { price: total })}
            </dd>
          </div>
        ))}
        {/* Without a fee and a coupon the line at the bottom is already the subtotal */}
        {(fee !== null || couponDiscount > 0) && (
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{t("subtotal")}</dt>
            <dd className="shrink-0 font-bold">
              {t("price", { price: getOrderTotal(lines, null) })}
            </dd>
          </div>
        )}
        {couponDiscount > 0 && (
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{t("discount")}</dt>
            <dd className="shrink-0 font-bold text-success">
              <bdi>{t("minusPrice", { price: couponDiscount })}</bdi>
            </dd>
          </div>
        )}
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">{t("delivery")}</dt>
          <dd className="font-bold" aria-live="polite">
            {isLoading ? (
              <>
                <Skeleton className="h-5 w-24" />
                <span className="sr-only">{t("deliveryLoading")}</span>
              </>
            ) : fee === null ? (
              t(needsAddress ? "deliveryNoAddress" : "deliveryPending")
            ) : (
              t("price", { price: fee })
            )}
          </dd>
        </div>
        <Separator />
        <div className="flex justify-between gap-4 text-lg leading-7 font-black">
          <dt>{t(fee === null ? "totalBeforeDelivery" : "total")}</dt>
          <dd className="shrink-0 text-primary">
            {t("price", { price: getOrderTotal(lines, fee) - couponDiscount })}
          </dd>
        </div>
      </dl>
      {quote?.pricingSource === "DISTANCE" && (
        <p className="text-xs text-muted-foreground">
          {t.rich("attribution", {
            ors: (chunks) => (
              <a
                href="https://openrouteservice.org/"
                target="_blank"
                rel="noreferrer"
                className="underline"
              >
                {chunks}
              </a>
            ),
            osm: (chunks) => (
              <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noreferrer"
                className="underline"
              >
                {chunks}
              </a>
            ),
          })}
        </p>
      )}
      {error && (
        <div className="flex flex-col items-start gap-2">
          <PlaceOrderErrorAlert error={error} sentItems={[]} lines={[]} />
          {isRetryableQuote(getProblem(error)) && (
            <Button type="button" variant="outline" onClick={onRetry}>
              {tError("retry")}
            </Button>
          )}
          {canRecover && <p className="text-sm">{tAvailability("recovery")}</p>}
        </div>
      )}
      {children}
    </Card>
  );
}
