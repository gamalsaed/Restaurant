"use client";

import { CheckboxGroup } from "@base-ui/react/checkbox-group";
import { Check, ShoppingBag, TriangleAlert } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useContext, useId, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { OrderingNotice } from "@/features/restaurant-availability/_components/ordering-notice";
import { useRestaurantAvailability } from "@/features/restaurant-availability/_hooks/use-restaurant-availability";
import { Link } from "@/i18n/navigation";
import { CartContext } from "@/shared/providers/cart-provider";
import { cn } from "cn";
import { DiscountContext } from "@/app/[locale]/(customer)/_components/discount-provider";
import { OldPrice } from "@/app/[locale]/(customer)/_components/old-price";
import { QuantityInput } from "@/app/[locale]/(customer)/_components/quantity-input";
import { getUnitPrice } from "@/app/[locale]/(customer)/cart/_utils/cart.utils";
import { ComboContents } from "@/app/[locale]/(customer)/products/_components/combo-contents";
import { checkDiscount } from "@/app/[locale]/(customer)/products/_utils/product.utils";
import type { ProductFormProps } from "@/app/[locale]/(customer)/products/_types/product.types";

const pillClass =
  "relative min-h-11 cursor-pointer rounded-lg border border-input bg-card px-4 text-sm font-bold transition-colors hover:border-primary has-focus-visible:border-ring has-focus-visible:inset-ring-2 has-focus-visible:inset-ring-ring has-data-checked:border-primary has-data-checked:bg-cream has-data-checked:text-secondary-foreground motion-reduce:transition-none";

export function ProductForm({
  product: menuProduct,
  editedItem,
  options,
  selected,
  onSelectedChange,
  isOverlay,
  onSaved,
}: ProductFormProps) {
  const t = useTranslations("ProductPage");
  const tAvailability = useTranslations("RestaurantAvailability");
  const { status } = useRestaurantAvailability();
  const isEnglish = useLocale() === "en";
  const id = useId();
  const product = checkDiscount(menuProduct, useContext(DiscountContext));

  const isByWeight = product.pricingType === "WEIGHT";
  const [extras, setExtras] = useState<string[]>(
    // Drops extras the menu doesn't have any more, the customer couldn't see them to remove them
    product.extras
      .map(({ slug }) => slug)
      .filter((slug) => editedItem?.extraSlugs.includes(slug)),
  );
  const [notes, setNotes] = useState(editedItem?.customerNotes ?? "");
  const [quantity, setQuantity] = useState(editedItem?.quantity ?? 1);
  const { addItem } = useContext(CartContext);

  // An item from the cart can have a choice that ran out since it was added
  const isUnavailable = options.some(
    (option) => option.id === selected && !option.isAvailable,
  );

  const variantId = isByWeight ? null : (selected ?? null);
  const weightGrams = isByWeight ? Number(selected) : null;
  const unitPrice = getUnitPrice(product, variantId, weightGrams, extras);
  const total = unitPrice === null ? null : unitPrice * quantity;
  const oldUnitPrice =
    product.discountPercent === null
      ? null
      : getUnitPrice({ ...product, discountPercent: null }, variantId, weightGrams, extras);

  function saveToCart() {
    // Also when the restaurant closed while this was open
    if (status !== "open") return;
    addItem(
      {
        productSlug: product.slug,
        variantId,
        weightGrams,
        extraSlugs: extras,
        customerNotes: notes,
        quantity,
      },
      editedItem?.id,
    );
    onSaved();
  }

  return (
    <div className="mt-5 flex flex-col gap-5">
      <ComboContents product={product} />
      {options.length > 0 && (
        <div>
          <h2 id={`${id}-options`} className="leading-6 font-bold">
            {t(
              `choose.${isByWeight ? "WEIGHT" : (product.variantType ?? "OTHER")}`,
            )}
          </h2>
          <RadioGroup
            aria-labelledby={`${id}-options`}
            value={selected}
            onValueChange={onSelectedChange}
            className="mt-2.5 flex flex-wrap"
          >
            {options.map((option) => (
              <Label
                key={option.id}
                className={`group/pill ${pillClass} has-data-disabled:cursor-not-allowed has-data-disabled:border-border has-data-disabled:bg-disabled has-data-disabled:text-muted-foreground`}
              >
                {/* Invisible but covers the pill, so it still works with the keyboard */}
                <RadioGroupItem
                  value={option.id}
                  disabled={!option.isAvailable}
                  className="absolute inset-0 aspect-auto size-full opacity-0 disabled:opacity-0"
                />
                {option.isAvailable
                  ? option.name
                  : t("unavailable", { name: option.name })}
                <Check
                  aria-hidden="true"
                  className="hidden size-4 group-has-data-checked/pill:block"
                />
              </Label>
            ))}
          </RadioGroup>
        </div>
      )}

      {product.extras.length > 0 && (
        <div>
          <h2 id={`${id}-extras`} className="leading-6 font-bold">
            {t("extras")}
          </h2>
          <CheckboxGroup
            aria-labelledby={`${id}-extras`}
            value={extras}
            onValueChange={setExtras}
            className="mt-2.5 flex flex-wrap gap-2"
          >
            {product.extras.map((extra) => (
              <Label key={extra.slug} className={pillClass}>
                <Checkbox value={extra.slug} />
                {(isEnglish && extra.nameEn) || extra.nameAr}
                <span className="text-xs text-muted-foreground">
                  {t("extraPrice", { price: extra.price })}
                </span>
              </Label>
            ))}
          </CheckboxGroup>
        </div>
      )}

      <div>
        <Label htmlFor={`${id}-notes`}>{t("notes")}</Label>
        <Textarea
          id={`${id}-notes`}
          placeholder={t("notesPlaceholder")}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          className="mt-1.5 md:min-h-12 md:py-3"
        />
      </div>

      {total === null ? (
        <div className="flex flex-col gap-3.5 pb-[env(safe-area-inset-bottom)]">
          {/* Always on the page, so it isn't announced as an urgent alert */}
          <Alert role="note">
            <TriangleAlert aria-hidden="true" className="text-primary" />
            <AlertDescription>{t("pendingNotice")}</AlertDescription>
          </Alert>
          {!isOverlay && (
            <Link href="/menu" className={cn(buttonVariants(), "w-full")}>
              {t("backToMenu")}
            </Link>
          )}
        </div>
      ) : (
        <>
          {isUnavailable && (
            <Alert role="note" id={`${id}-unavailable`}>
              <TriangleAlert aria-hidden="true" className="text-primary" />
              <AlertDescription>{t("chooseAnother")}</AlertDescription>
            </Alert>
          )}
          <OrderingNotice />
          {/* Stays on screen while the choices scroll. The minus margins take it to the edges of the card */}
          <div className="sticky bottom-0 z-10 -mx-4 -mb-4 flex flex-col gap-3 rounded-b-xl border-t bg-card px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] md:-mx-6 md:-mb-6 md:px-6">
            <div className="flex flex-wrap items-center gap-x-2">
              <p role="status" className="text-lg leading-7 font-black text-primary">
                {t("total", { total })}
              </p>
              {oldUnitPrice !== null && <OldPrice price={oldUnitPrice * quantity} />}
            </div>
            <div className="flex items-center gap-3">
              <QuantityInput quantity={quantity} onQuantityChange={setQuantity} />
              <Button
                className="h-auto min-h-11 min-w-0 flex-1 font-extrabold whitespace-normal"
                disabled={isUnavailable || status !== "open"}
                aria-describedby={isUnavailable ? `${id}-unavailable` : undefined}
                onClick={saveToCart}
              >
                {status === "open"
                  ? t(editedItem ? "saveChanges" : "addToCart")
                  : tAvailability(`button.${status}`)}
                <ShoppingBag aria-hidden="true" className="size-4.5 max-sm:hidden" />
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
