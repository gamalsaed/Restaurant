"use client";

import { useTranslations } from "next-intl";
import { useContext } from "react";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { CartContext } from "@/shared/providers/cart-provider";
import type { OrderAgainButtonProps } from "../_types/order.types";

export function OrderAgainButton({ items, className }: OrderAgainButtonProps) {
  const t = useTranslations("AccountPage.orders");
  const router = useRouter();
  const { addItem, isLoaded } = useContext(CartContext);

  function orderAgain() {
    items.forEach(({ productSlug, variantId, weightGrams, customerNotes, quantity, extras }) =>
      addItem({
        productSlug,
        variantId,
        weightGrams,
        customerNotes,
        quantity,
        extraSlugs: extras.map(({ slug }) => slug),
      }),
    );
    router.push("/cart");
  }

  return (
    <Button className={className} disabled={!isLoaded} onClick={orderAgain}>
      {t("orderAgain")}
    </Button>
  );
}
