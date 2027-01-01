import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import { useOrderFormat } from "../_hooks/use-order-format";
import type { OrderSectionProps } from "../_types/order-details.types";
import { getName } from "../_utils/order-details.utils";

export function OrderPrint({ order, ...settings }: OrderSectionProps) {
  const t = useTranslations("Admin.Tools");
  const payment = useTranslations("Admin.Orders.Details.Payment");
  const locale = useLocale();
  const { price, dateTime } = useOrderFormat(settings);
  const [mode, setMode] = useState<"kitchen" | "cashier" | null>(null);
  const cashier = mode === "cashier";

  function print(kind: "kitchen" | "cashier") {
    flushSync(() => setMode(kind));
    try {
      window.print();
    } finally {
      setMode(null);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      {(["kitchen", "cashier"] as const).map(kind => (
        <Button key={kind} type="button" variant="outline" onClick={() => print(kind)}>{t(kind)}</Button>
      ))}
      {mode && createPortal(
        <article data-order-print="" className="hidden wrap-anywhere text-black print:block" dir={locale === "ar" ? "rtl" : "ltr"}>
          <style>{'@media print { body > :not([data-order-print]) { display:none !important } }'}</style>
          <h1 className="text-xl font-bold">{t(mode)} <bdi>#{order.number}</bdi></h1>
          <p>{dateTime(order.createdAt)}</p>
          {order.items.map(item => (
            <section key={item.id} className="break-inside-avoid border-b py-2">
              <strong>{item.quantity} × {getName(locale, item.productNameAr, item.productNameEn)}</strong>
              {item.variantNameAr && <p>{getName(locale, item.variantNameAr, item.variantNameEn)}</p>}
              {item.weightGrams && <p>{item.weightGrams} g</p>}
              {item.extras.map(extra => (
                <p key={extra.id}>+ {getName(locale, extra.nameAr, extra.nameEn)} × {extra.quantityPerItem} {t("each")}</p>
              ))}
              {!cashier && item.customerNotes && <p>{item.customerNotes}</p>}
              {cashier && <p>{price(item.lineTotal)}</p>}
            </section>
          ))}
          {cashier && (
            <div className="break-inside-avoid">
              <p>{payment("subtotal")} {price(order.subtotal)}</p>
              <p>{t("discount")} {price(order.discount)}</p>
              <p>{payment("deliveryFee")} {price(order.deliveryFee)}</p>
              <strong>{payment("total")} {price(order.total)}</strong>
            </div>
          )}
        </article>, document.body,
      )}
    </div>
  );
}
