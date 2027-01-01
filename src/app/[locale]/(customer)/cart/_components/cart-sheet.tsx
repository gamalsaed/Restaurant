import { ArrowLeft, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useContext } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { MissingItemsAlert } from "@/app/[locale]/(customer)/checkout/_components/missing-items-alert";
import { DiscountContext } from "@/app/[locale]/(customer)/_components/discount-provider";
import { checkDiscount } from "@/app/[locale]/(customer)/products/_utils/product.utils";
import { OrderingNotice } from "@/features/restaurant-availability/_components/ordering-notice";
import { Link } from "@/i18n/navigation";
import { CartContext } from "@/shared/providers/cart-provider";
import type { CartSheetProps } from "../_types/cart.types";
import { getCartLines, getUnavailableItems } from "../_utils/cart.utils";
import { CartItemCard } from "./cart-item-card";
import { CartSummary } from "./cart-summary";

// Opens after adding a product, so the customer sees it went in
export function CartSheet({ products, open, onOpenChange, staysOnPage }: CartSheetProps) {
  const t = useTranslations("CartPage");
  const isEnglish = useLocale() === "en";
  const { items, removeItems } = useContext(CartContext);
  const now = useContext(DiscountContext);
  const lines = getCartLines(items, products.map((product) => checkDiscount(product, now)));
  const missingItems = getUnavailableItems(items, lines);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      {/* Same side as the cart button in the navbar */}
      <SheetContent side={isEnglish ? "right" : "left"} showCloseButton={false} className="customer-theme">
        <SheetHeader className="flex-row items-center justify-between pe-5 pb-0">
          <SheetTitle className="font-black">{t("title")}</SheetTitle>
          <SheetClose render={<Button variant="outline" className="min-w-0" />}>
            {t("close")}
            <X aria-hidden="true" />
          </SheetClose>
        </SheetHeader>

        <div className="flex flex-1 flex-col gap-3.5 overflow-y-auto px-5 pb-5">
          {missingItems.length > 0 && (
            <MissingItemsAlert
              count={missingItems.length}
              onRemove={() => removeItems(missingItems)}
            />
          )}

          <OrderingNotice />

          {lines.map((line) => (
            <CartItemCard key={line.item.id} {...line} />
          ))}

          {items.length > 0 ? (
            <CartSummary lines={lines}>
              <Link href="/cart" className={buttonVariants()}>
                {t("viewCart")}
                <ArrowLeft aria-hidden="true" className="size-4.5 ltr:rotate-180" />
              </Link>
            </CartSummary>
          ) : (
            <p className="py-10 text-center text-[15px] text-muted-foreground">
              {t("empty.title")}
            </p>
          )}

          <Link
            href="/menu"
            onNavigate={(event) => {
              if (!staysOnPage) return;
              event.preventDefault();
              onOpenChange(false);
            }}
            className={buttonVariants({ variant: "link", className: "self-center" })}
          >
            {t("continueShopping")}
            <ArrowLeft aria-hidden="true" className="size-4.5 ltr:hidden" />
          </Link>
        </div>
      </SheetContent>
    </Sheet>
  );
}
