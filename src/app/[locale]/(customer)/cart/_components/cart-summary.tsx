import { useLocale, useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import type { CartSummaryProps } from "../_types/cart.types";
import { getCartTotal } from "../_utils/cart.utils";

export function CartSummary({ lines, children }: CartSummaryProps) {
  const t = useTranslations("CartPage");
  const isEnglish = useLocale() === "en";

  return (
    <Card className="shrink-0 gap-3 p-4 md:p-5.5">
      <h2 className="text-[21px] leading-7.5 font-bold">{t("summary")}</h2>
      <dl className="flex flex-col gap-3">
        {lines.map(({ item, product, unitPrice }) => (
          <div key={item.id} className="flex justify-between gap-4">
            <dt className="text-muted-foreground">
              {t("summaryItem", {
                quantity: item.quantity,
                name: (isEnglish && product.nameEn) || product.nameAr,
              })}
            </dt>
            <dd className="shrink-0 font-bold text-secondary-foreground">
              {t("price", { price: unitPrice * item.quantity })}
            </dd>
          </div>
        ))}
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">{t("delivery")}</dt>
          <dd>{t("deliveryPending")}</dd>
        </div>
        <Separator />
        <div className="flex justify-between gap-4 font-bold">
          <dt>{t("total")}</dt>
          <dd role="status" className="shrink-0 text-secondary-foreground">
            {t("price", { price: getCartTotal(lines) })}
          </dd>
        </div>
      </dl>
      {lines.some(({ product }) => product.isSample) && (
        <p className="text-xs text-muted-foreground">{t("sampleData")}</p>
      )}
      {children}
    </Card>
  );
}
