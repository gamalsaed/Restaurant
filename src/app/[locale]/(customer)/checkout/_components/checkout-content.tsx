"use client";

import { useLocale, useTranslations } from "next-intl";
import { useContext } from "react";
import { DiscountContext } from "@/app/[locale]/(customer)/_components/discount-provider";
import { checkDiscount } from "@/app/[locale]/(customer)/products/_utils/product.utils";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Link } from "@/i18n/navigation";
import { ErrorBox } from "@/shared/components/error-box";
import { CartContext } from "@/shared/providers/cart-provider";
import { usePlaceOrder } from "../_hooks/use-place-order";
import { useCheckout } from "../_hooks/use-checkout";
import type { CheckoutContentProps } from "../_types/checkout.types";
import { getSummary } from "../_utils/checkout";
import { getProblem, isSameCart, isUnsuccessful } from "../_utils/place-order.utils";
import { CheckoutForm } from "./checkout-form";
import { MissingItemsAlert } from "./missing-items-alert";
import { PlaceOrderErrorAlert } from "./place-order-error";
import { UnconfirmedOrderDialog } from "./unconfirmed-order-dialog";

export function CheckoutContent({ products, userId }: CheckoutContentProps) {
  const t = useTranslations("CheckoutPage");
  const tEmpty = useTranslations("CartPage.empty");
  const tConfirmation = useTranslations("OrderConfirmationPage");
  const tStatus = useTranslations("OrderStatus");
  const tError = useTranslations("ErrorPage");
  const isEnglish = useLocale() === "en";
  const now = useContext(DiscountContext);
  const { removeItems } = useContext(CartContext);
  const { items, getLatestItems, addresses, isLoading, isError } = useCheckout(userId);
  // Here and not in the form, which starts again when a new address is added
  const { placeOrder, confirmOrder, reset, isPending, placed, error, sentItems } =
    usePlaceOrder(userId, getLatestItems);

  // Before everything else, so there is no confirm button left to press
  if (placed && !placed.isVerified) {
    return (
      <Empty role="status">
        <EmptyHeader>
          <EmptyTitle>{t(placed.isCheckFailed ? "placed.checkFailed" : "placed.checking")}</EmptyTitle>
        </EmptyHeader>
        {placed.isCheckFailed && (
          <EmptyContent>
            <Button type="button" onClick={placed.retry}>
              {tError("retry")}
            </Button>
          </EmptyContent>
        )}
      </Empty>
    );
  }

  if (placed) {
    return (
      <Empty role="status">
        <EmptyHeader>
          {/* "Saved" would sound like good news about an order that didn't work out */}
          <EmptyTitle>
            {isUnsuccessful(placed.status)
              ? tConfirmation("status", { status: tStatus(placed.status) })
              : t("placed.saved")}
          </EmptyTitle>
          {!placed.isCartCleared && <EmptyDescription>{t("placed.checkCart")}</EmptyDescription>}
        </EmptyHeader>
        <EmptyContent>
          <Link href={placed.href} className={buttonVariants()}>
            {t("placed.open")}
          </Link>
        </EmptyContent>
      </Empty>
    );
  }

  if (isLoading) return <div className="min-h-dvh" />;
  if (isError) return <ErrorBox error={t("loadError")} />;

  const { lines, hasUnavailable } = getSummary(
    items,
    products.map((product) => checkDiscount(product, now)),
    isEnglish,
  );

  // Off the menu, or without a price we can charge
  const missingItems = items.filter(({ id }) => !lines.some((line) => line.id === id));

  if (items.length === 0) {
    // The order is emptying the cart, don't say "empty cart" before the answer is shown
    if (isPending) {
      return (
        <p role="status" className="min-h-dvh text-muted-foreground">
          {t("sending")}
        </p>
      );
    }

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

  const missingAlert = missingItems.length > 0 && (
    <MissingItemsAlert count={missingItems.length} onRemove={() => removeItems(missingItems)} />
  );

  const problem = error && getProblem(error);
  // After the cart changes, an old error could name an item that is already fixed
  const isErrorShown =
    !isPending &&
    problem !== "unconfirmed" &&
    (problem === "cartChanged" || isSameCart(sentItems, items));

  return (
    <>
      {/* The key starts the form again when a new address is added, so it gets picked */}
      <CheckoutForm
        key={addresses[0]?.id}
        lines={lines}
        addresses={addresses}
        onSubmit={(values) => placeOrder(values, items)}
        onAddressChange={reset}
        isPending={isPending}
        isBlocked={hasUnavailable}
      >
        {hasUnavailable && (
          <>
            <ErrorBox error={t("unavailable")} />
            <Link href="/cart" className={buttonVariants({ variant: "outline" })}>
              {t("reviewCart")}
            </Link>
            {missingAlert}
          </>
        )}
        {error && isErrorShown && (
          <PlaceOrderErrorAlert error={error} sentItems={sentItems} lines={lines} />
        )}
      </CheckoutForm>
      <UnconfirmedOrderDialog
        open={problem === "unconfirmed" && !isPending}
        onConfirm={confirmOrder}
        onCancel={reset}
      />
    </>
  );
}
