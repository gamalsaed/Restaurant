import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import type { OrderSummaryProps } from "../_types/checkout.types";
import { getOrderTotal } from "../_utils/checkout";

export function OrderSummary({ lines, deliveryFee, children }: OrderSummaryProps) {
  const t = useTranslations("CheckoutPage.summary");

  return (
    <Card className="gap-3 p-4 md:p-5.5">
      <h2 className="text-[21px] leading-7.5 font-bold">{t("title")}</h2>
      <dl className="flex flex-col gap-3">
        {lines.map(({ id, name, quantity, total }) => (
          <div key={id} className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{t("item", { quantity, name })}</dt>
            <dd className="shrink-0 font-bold text-secondary-foreground">
              {t("price", { price: total })}
            </dd>
          </div>
        ))}
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">{t("delivery")}</dt>
          <dd className="font-bold">
            {deliveryFee === null ? t("deliveryPending") : t("price", { price: deliveryFee })}
          </dd>
        </div>
        <Separator />
        <div className="flex justify-between gap-4 font-bold">
          <dt>{t(deliveryFee === null ? "totalBeforeDelivery" : "total")}</dt>
          <dd className="shrink-0 text-secondary-foreground">
            {t("price", { price: getOrderTotal(lines, deliveryFee) })}
          </dd>
        </div>
      </dl>
      {lines.some(({ isSample }) => isSample) && (
        <p className="text-xs text-muted-foreground">{t("sampleData")}</p>
      )}
      {children}
    </Card>
  );
}
