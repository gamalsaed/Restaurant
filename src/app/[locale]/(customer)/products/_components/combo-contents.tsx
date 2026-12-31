"use client";

import { cn } from "cn";
import { useLocale, useTranslations } from "next-intl";
import { useContext } from "react";
import { DiscountContext } from "@/app/[locale]/(customer)/_components/discount-provider";
import type { ComboContentsProps } from "../_types/product.types";
import { getComboSaving } from "../_utils/product.utils";

// What the customer gets in the combo, and what it saves them today
export function ComboContents({ product, className }: ComboContentsProps) {
  const t = useTranslations("ProductPage.combo");
  const isEnglish = useLocale() === "en";
  const saving = getComboSaving(product, useContext(DiscountContext));
  if (!product.comboItems?.length) return null;

  return (
    <div className={cn("flex flex-col gap-1.5 text-sm", className)}>
      <p className="font-bold">{t("contents")}</p>
      <ul className="flex flex-col gap-0.5 text-muted-foreground">
        {product.comboItems.map((item, index) => {
          const choice = (isEnglish && item.variantNameEn) || item.variantNameAr;
          return (
            <li key={index} className="wrap-anywhere">
              {t("item", { quantity: item.quantity, name: (isEnglish && item.nameEn) || item.nameAr })}
              {choice && ` · ${choice}`}
            </li>
          );
        })}
      </ul>
      {saving && (
        <p className="font-bold text-secondary-foreground">
          {t("saving", { total: saving.total, saving: saving.saving })}
        </p>
      )}
    </div>
  );
}
