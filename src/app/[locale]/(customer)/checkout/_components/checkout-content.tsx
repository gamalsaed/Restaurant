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
import { CartContext } from "@/shared/providers/cart-provider";
import { usePlaceOrder } from "../_hooks/use-place-order";
import { useCheckout } from "../_hooks/use-checkout";
import type { CheckoutContentProps } from "../_types/checkout.types";
import { getSummaryLines } from "../_utils/checkout";
import { getProblem, isSameCart } from "../_utils/place-order.utils";
import { CheckoutForm } from "./checkout-form";
import { MissingItemsAlert } from "./missing-items-alert";
import { PlaceOrderErrorAlert } from "./place-order-error";
import { UnconfirmedOrderDialog } from "./unconfirmed-order-dialog";

export function CheckoutContent({ products, userId }: CheckoutContentProps) {
  const t = useTranslations("CheckoutPage");
  const tEmpty = useTranslations("CartPage.empty");
  const isEnglish = useLocale() === "en";
  const now = useContext(DiscountContext);
  const { removeItems } = useContext(CartContext);
  const { items, getLatestItems, addresses, isLoading, isError } = useCheckout(userId);
  // Here and not in the form, which starts again when a new address is added
  const { placeOrder, confirmOrder, reset, isPending, error, sentItems } = usePlaceOrder(
    userId,
    getLatestItems,
  );

  if (isLoading) return <div className="min-h-dvh" />;
  if (isError) return <ErrorBox error={t("loadError")} />;

  const lines = getSummaryLines(
    items,
    products.map((product) => checkDiscount(product, now)),
    isEnglish,
  );

  // Off the menu, or without a price we can charge
  const missingItems = items.filter(({ id }) => !lines.some((line) => line.id === id));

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

  const missingAlert = missingItems.length > 0 && (
    <MissingItemsAlert count={missingItems.length} onRemove={() => removeItems(missingItems)} />
  );
  if (lines.length === 0) return missingAlert;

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
        isBlocked={missingItems.length > 0}
      >
        {missingAlert}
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
