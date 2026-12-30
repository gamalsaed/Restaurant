"use client";

import { useLocale, useTranslations } from "next-intl";
import { useContext } from "react";
import { DiscountContext } from "@/app/[locale]/(customer)/_components/discount-provider";
import { checkDiscount } from "@/app/[locale]/(customer)/products/_utils/product.utils";
import { buttonVariants } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Link } from "@/i18n/navigation";
import { ErrorBox } from "@/shared/components/error-box";
import { useCheckout } from "../_hooks/use-checkout";
import type { CheckoutContentProps } from "../_types/checkout.types";
import { getSummary } from "../_utils/checkout";
import { CheckoutForm } from "./checkout-form";

export function CheckoutContent({ products, userId }: CheckoutContentProps) {
  const t = useTranslations("CheckoutPage");
  const tEmpty = useTranslations("CartPage.empty");
  const isEnglish = useLocale() === "en";
  const now = useContext(DiscountContext);
  const { items, addresses, isLoading, isError } = useCheckout(userId);

  if (isLoading) return <div className="min-h-dvh" />;
  if (isError) return <ErrorBox error={t("loadError")} />;

  const { lines, hasUnavailable } = getSummary(
    items,
    products.map((product) => checkDiscount(product, now)),
    isEnglish,
  );

  if (items.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>{tEmpty("title")}</EmptyTitle>
          <EmptyDescription>{tEmpty("description")}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Link href="/menu" className={buttonVariants()}>
            {tEmpty("goToMenu")}
          </Link>
        </EmptyContent>
      </Empty>
    );
  }

  // The key starts the form again when a new address is added, so it gets picked
  return <CheckoutForm key={addresses[0]?.id} lines={lines} hasUnavailable={hasUnavailable} addresses={addresses} />;
}
