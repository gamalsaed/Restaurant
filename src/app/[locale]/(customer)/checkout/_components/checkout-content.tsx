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
import { OrderingNotice } from "@/features/restaurant-availability/_components/ordering-notice";
import { useRestaurantAvailability } from "@/features/restaurant-availability/_hooks/use-restaurant-availability";
import { Link } from "@/i18n/navigation";
import { ErrorBox } from "@/shared/components/error-box";
import { CartContext } from "@/shared/providers/cart-provider";
import { useCoupon } from "../_hooks/use-coupon";
import { usePlaceOrder } from "../_hooks/use-place-order";
import { useCheckout } from "../_hooks/use-checkout";
import type { CheckoutContentProps } from "../_types/checkout.types";
import { getOrderTotal, getSummary } from "../_utils/checkout";
import {
  getProblem,
  hasUnconfirmedOrder,
  isSameCart,
  isUnsuccessful,
} from "../_utils/place-order.utils";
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
  const tAvailability = useTranslations("RestaurantAvailability");
  const { isOpen, isLoading: isChecking } = useRestaurantAvailability();
  const isEnglish = useLocale() === "en";
  const now = useContext(DiscountContext);
  const { removeItems } = useContext(CartContext);
  const { items, getLatestItems, addresses, isLoading, isError } = useCheckout(userId);
  const { lines, hasUnavailable } = getSummary(
    items,
    products.map((product) => checkDiscount(product, now)),
    isEnglish,
  );
  // These two are here and not in the form, which starts again when a new address is added
  const coupon = useCoupon(
    userId,
    items,
    getOrderTotal(lines, null).toFixed(2),
    isOpen && !hasUnavailable,
  );
  const { placeOrder, confirmOrder, reset, isPending, placed, error, sentItems } =
    usePlaceOrder(userId, getLatestItems, coupon.remove);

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

  // Sending an unanswered order again only finds it, so that stays possible
  // while closed or without a delivery fee
  const canRecover = !!userId && hasUnconfirmedOrder(userId);
  const canCheckOrder = !isOpen && canRecover;

  const problem = error && getProblem(error);
  // Once it's open again, "the restaurant is closed" is no longer true
  const isOldClosedError =
    isOpen && (problem === "RESTAURANT_CLOSED" || problem === "RESTAURANT_NOT_CONFIGURED");
  // After the cart changes, an old error could name an item that is already fixed
  const isErrorShown =
    !isPending &&
    !isOldClosedError &&
    problem !== "unconfirmed" &&
    (problem === "cartChanged" || isSameCart(sentItems, items));
  // The form shows these itself, together with what to do about them
  const addressRefusal =
    isErrorShown && (problem === "DELIVERY_ADDRESS_CHANGED" || problem === "not-found")
      ? problem
      : undefined;

  return (
    <>
      {/* No key from the addresses: a refresh must not restart the form and switch the address */}
      <CheckoutForm
        userId={userId}
        canRecover={canRecover}
        lines={lines}
        coupon={
          userId
            ? {
                ...coupon,
                // The last error may be about the coupon that was there before
                apply: (code) => {
                  coupon.apply(code);
                  reset();
                },
                remove: () => {
                  coupon.remove();
                  reset();
                },
              }
            : undefined
        }
        addresses={addresses}
        refusedProblem={addressRefusal}
        onSubmit={(values, delivery) => placeOrder(values, items, delivery)}
        onAddressChange={reset}
        isPending={isPending}
        isBlocked={hasUnavailable || (!isOpen && !canCheckOrder)}
      >
        {!isOpen && !isChecking && (
          <>
            <OrderingNotice />
            {canCheckOrder && <p className="text-sm">{tAvailability("recovery")}</p>}
            <div className="flex flex-wrap gap-2">
              {/* The unavailable items below come with their own cart link */}
              {!hasUnavailable && (
                <Link href="/cart" className={buttonVariants({ variant: "outline" })}>
                  {t("reviewCart")}
                </Link>
              )}
              <Link href="/menu" className={buttonVariants({ variant: "link" })}>
                {tEmpty("goToMenu")}
              </Link>
            </div>
          </>
        )}
        {hasUnavailable && (
          <>
            <ErrorBox error={t("unavailable")} />
            <Link href="/cart" className={buttonVariants({ variant: "outline" })}>
              {t("reviewCart")}
            </Link>
            {missingAlert}
          </>
        )}
        {error && isErrorShown && !addressRefusal && (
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
