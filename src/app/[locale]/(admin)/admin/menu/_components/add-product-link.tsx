"use client";

import { Plus } from "lucide-react";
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
    <Link href={getProductHref("new", url)} className={buttonVariants()}>
      <Plus aria-hidden="true" />
      {t("add")}
    </Link>
  );
}
