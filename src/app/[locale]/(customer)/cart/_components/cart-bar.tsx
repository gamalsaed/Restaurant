"use client";

import { ArrowLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { useContext } from "react";
import { DiscountContext } from "@/app/[locale]/(customer)/_components/discount-provider";
import { checkDiscount } from "@/app/[locale]/(customer)/products/_utils/product.utils";
import { Link } from "@/i18n/navigation";
import { CartContext } from "@/shared/providers/cart-provider";
import type { CartBarProps } from "../_types/cart.types";
import { getCartCount, getCartLines, getCartTotal } from "../_utils/cart.utils";

// Phones only. It has to be the last thing on the page: it stays at the bottom of the screen until the footer
export function CartBar({ products }: CartBarProps) {
  const t = useTranslations("CartPage");
  const { items } = useContext(CartContext);
  const now = useContext(DiscountContext);
  // Only what can be ordered, so the number and the price are about the same items
  const lines = getCartLines(items, products.map((product) => checkDiscount(product, now)));
  if (lines.length === 0) return null;

  return (
    <Link
      href="/cart"
      className="sticky bottom-0 z-20 flex items-center justify-between gap-3 bg-primary px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-[15px] leading-6 font-extrabold text-primary-foreground outline-none focus-visible:inset-ring-3 focus-visible:inset-ring-sun active:bg-primary-hover md:hidden"
    >
      <span>
        {t("barSummary", {
          count: getCartCount(lines.map(({ item }) => item)),
          price: t("price", { price: getCartTotal(lines) }),
        })}
      </span>
      <span className="flex shrink-0 items-center gap-1.5">
        {t("bar")}
        <ArrowLeft aria-hidden="true" className="size-4.5 ltr:rotate-180" />
      </span>
    </Link>
  );
}
