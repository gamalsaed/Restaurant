"use client";

import { ArrowLeft, ShoppingBag } from "lucide-react";
import { useTranslations } from "next-intl";
import { useContext } from "react";
import { ErrorBox } from "@/shared/components/error-box";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { DiscountContext } from "@/app/[locale]/(customer)/_components/discount-provider";
import { checkDiscount } from "@/app/[locale]/(customer)/products/_utils/product.utils";
import { OrderingNotice } from "@/features/restaurant-availability/_components/ordering-notice";
import { useRestaurantAvailability } from "@/features/restaurant-availability/_hooks/use-restaurant-availability";
import { Link } from "@/i18n/navigation";
import { CartContext } from "@/shared/providers/cart-provider";
import type { CartContentProps } from "../_types/cart.types";
import { getCartLines, getUnavailableItems } from "../_utils/cart.utils";
import { CartItemCard } from "./cart-item-card";
import { CartSummary } from "./cart-summary";

export function CartContent({ products, hiddenProducts }: CartContentProps) {
  const t = useTranslations("CartPage");
  const { items, isLoaded } = useContext(CartContext);
  const { isOpen } = useRestaurantAvailability();

  const now = useContext(DiscountContext);
  const lines = getCartLines(items, products.map((product) => checkDiscount(product, now)));
  const unavailable = getUnavailableItems(items, lines);

  // Keeps the footer from jumping while the saved cart is read
  if (!isLoaded) return <div className="min-h-dvh" />;

  if (items.length === 0) {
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
      <h1 className="text-[28px] leading-10.25 font-black md:text-[40px] md:leading-14.5">
        {t("title")}
      </h1>
      <p className="text-[15px] leading-5.5 text-muted-foreground">
        {t("description")}
      </p>

      {unavailable.length > 0 && <ErrorBox error={t("unavailable.notice")} />}

      <div className="grid items-start gap-4.5 md:gap-6 lg:grid-cols-[1fr_minmax(0,25rem)]">
        <ul className="flex min-w-0 flex-col gap-4.5">
          {lines.map((line, index) => (
            // Not the id: it changes after an edit, and the focus would be lost with the old card
            <li key={index}>
              <CartItemCard {...line} editsOnPage />
            </li>
          ))}
          {unavailable.map((item) => (
            <li key={item.id}>
              <CartItemCard
                item={item}
                product={[...products, ...hiddenProducts].find(({ slug }) => slug === item.productSlug)}
                unitPrice={null}
              />
            </li>
          ))}
        </ul>

        <div className="flex flex-col gap-3.5 lg:sticky lg:top-6">
          <CartSummary lines={lines}>
            <OrderingNotice />
            {unavailable.length > 0 || !isOpen ? (
              <Button disabled className="w-full">
                {t("checkout")}
              </Button>
            ) : (
              <Link href="/checkout" className={buttonVariants({ size: "lg", className: "w-full font-extrabold" })}>
                {t("checkout")}
                <ArrowLeft aria-hidden="true" className="size-4.5 ltr:rotate-180" />
              </Link>
            )}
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
