"use client";

import { ArrowLeft, ShoppingBag } from "lucide-react";
import { useTranslations } from "next-intl";
import { useContext } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { MissingItemsAlert } from "@/app/[locale]/(customer)/checkout/_components/missing-items-alert";
import { DiscountContext } from "@/app/[locale]/(customer)/_components/discount-provider";
import { checkDiscount } from "@/app/[locale]/(customer)/products/_utils/product.utils";
import { Link } from "@/i18n/navigation";
import { CartContext } from "@/shared/providers/cart-provider";
import type { CartContentProps } from "../_types/cart.types";
import { getCartLines } from "../_utils/cart.utils";
import { CartItemCard } from "./cart-item-card";
import { CartSummary } from "./cart-summary";

export function CartContent({ products }: CartContentProps) {
  const t = useTranslations("CartPage");
  const { items, isLoaded, removeItems } = useContext(CartContext);

  const now = useContext(DiscountContext);
  const lines = getCartLines(items, products.map((product) => checkDiscount(product, now)));

  // Keeps the footer from jumping while the saved cart is read
  if (!isLoaded) return <div className="min-h-dvh" />;

  const missingItems = items.filter(({ id }) => !lines.some((line) => line.item.id === id));
  const missingAlert = missingItems.length > 0 && (
    <MissingItemsAlert count={missingItems.length} onRemove={() => removeItems(missingItems)} />
  );

  // Items we can't show are still saved, so don't call the cart empty
  if (lines.length === 0 && missingAlert) {
    return (
      <div className="mx-auto flex max-w-188 flex-col gap-4.5 px-4 py-6 md:py-10">
        <h1 className="text-[28px] leading-10.25 font-bold md:text-[40px] md:leading-14.5">
          {t("title")}
        </h1>
        {missingAlert}
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <div className="mx-auto max-w-188 px-4 py-6 md:py-10">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ShoppingBag aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>
              <h1>{t("empty.title")}</h1>
            </EmptyTitle>
            <EmptyDescription>{t("empty.description")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Link href="/menu" className={buttonVariants()}>
              {t("empty.goToMenu")}
            </Link>
          </EmptyContent>
        </Empty>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4.5 px-4 py-6 md:gap-6 md:px-7 md:py-10 xl:px-18">
      <p className="text-xs leading-4.25 font-bold text-primary">
        {t("eyebrow")}
      </p>
      <h1 className="text-[28px] leading-10.25 font-bold md:text-[40px] md:leading-14.5">
        {t("title")}
      </h1>
      <p className="text-[15px] leading-5.5 text-muted-foreground">
        {t("description")}
      </p>

      {missingAlert}

      <div className="grid items-start gap-4.5 md:gap-6 lg:grid-cols-[1fr_minmax(0,25rem)]">
        <ul className="flex min-w-0 flex-col gap-4.5">
          {lines.map((line, index) => (
            // Not the id: it changes after an edit, and the focus would be lost with the old card
            <li key={index}>
              <CartItemCard {...line} editsOnPage />
            </li>
          ))}
        </ul>

        <div className="flex flex-col gap-3.5">
          <CartSummary lines={lines}>
            {/* Opens when the checkout page is built */}
            <Link href="/checkout" >
              <Button className="w-full">
                {t("checkout")}
                <ArrowLeft aria-hidden="true" className="size-4.5 ltr:rotate-180" />
              </Button>
            </Link>
          </CartSummary>

          <Link
            href="/menu"
            className={buttonVariants({ variant: "link", className: "self-center" })}
          >
            {t("continueShopping")}
            <ArrowLeft aria-hidden="true" className="size-4.5 ltr:hidden" />
          </Link>
        </div>
      </div>
    </div>
  );
}
