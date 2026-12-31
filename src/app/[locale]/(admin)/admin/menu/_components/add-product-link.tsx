"use client";

import { cn } from "cn";
import { Package, Percent, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useQueryStates } from "nuqs";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { getProductHref, productsUrlParsers } from "../_utils/products.utils";

// Carries the list's filters, so cancel can open the same list
export function AddProductLink() {
  const t = useTranslations("Admin.Products");
  const [url] = useQueryStates(productsUrlParsers);
  return (
    <>
      <Link href={getProductHref("new", url)} className={buttonVariants()}>
        <Plus aria-hidden="true" />
        {t("add")}
      </Link>
      <Link href={getProductHref("new-combo", url)} className={cn(buttonVariants({ variant: "outline" }))}>
        <Package aria-hidden="true" />
        {t("addCombo")}
      </Link>
      <Link href={getProductHref("discounts", url)} className={cn(buttonVariants({ variant: "outline" }))}>
        <Percent aria-hidden="true" />
        {t("addDiscount")}
      </Link>
    </>
  );
}
