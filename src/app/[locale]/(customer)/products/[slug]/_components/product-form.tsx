"use client";

import { CheckboxGroup } from "@base-ui/react/checkbox-group";
import { Check, ShoppingBag, TriangleAlert } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { Link } from "@/i18n/navigation";
import { cn } from "cn";
import type { ProductFormProps } from "../../../_types/product.types";
import { QuantityInput } from "./quantity-input";

// In grams, the same unit the order saves
const weights = [250, 500, 1000, 1500] as const;

const pillClass =
  "relative h-11 cursor-pointer rounded-lg border border-border bg-card px-4 text-sm has-focus-visible:border-ring has-focus-visible:inset-ring-1 has-focus-visible:inset-ring-ring has-data-checked:border-error-surface has-data-checked:bg-error-surface has-data-checked:text-secondary-foreground";

export function ProductForm({ product }: ProductFormProps) {
  const t = useTranslations("ProductPage");
  const isEnglish = useLocale() === "en";
  const id = useId();

  const isByWeight = product.pricingType === "WEIGHT";
  const options = isByWeight
    ? weights.map((grams) => ({
        id: String(grams),
        name: t(`weights.${grams}`),
        isAvailable: true,
      }))
    : product.variants.map((variant) => ({
        id: variant.id,
        name: (isEnglish && variant.nameEn) || variant.nameAr,
        isAvailable: variant.isAvailable,
      }));

  const [selected, setSelected] = useState(
    // The card shows the price of one kilo, so start with one kilo
    isByWeight ? "1000" : options.find((option) => option.isAvailable)?.id,
  );
  const [extras, setExtras] = useState<string[]>([]);
  const [quantity, setQuantity] = useState(1);

  // A bread or size has its own price, everything else uses the product price
  const variant = product.variants.find((variant) => variant.id === selected);
  const unitPrice =
    product.pricingType === "VARIANT"
      ? variant?.priceVerified
        ? variant.price
        : null
      : product.priceVerified
        ? product.basePrice
        : null;

  const extrasPrice = product.extras
    .filter((extra) => extras.includes(extra.slug))
    .reduce((sum, extra) => sum + extra.price, 0);

  // Same formula as lineTotal in the OrderItem table
  const weightInKilos = isByWeight ? Number(selected) / 1000 : 1;
  const total =
    unitPrice === null
      ? null
      : (unitPrice * weightInKilos + extrasPrice) * quantity;

  return (
    <div className="mt-5 flex flex-col gap-5">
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
            onValueChange={setSelected}
            className="mt-2.5 flex flex-wrap"
          >
            {options.map((option) => (
              <Label
                key={option.id}
                className={`group/pill ${pillClass} has-data-disabled:cursor-not-allowed has-data-disabled:border-disabled has-data-disabled:bg-disabled has-data-disabled:text-muted-foreground`}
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
          className="mt-1.5 md:min-h-12 md:py-3"
        />
      </div>

      {total === null ? (
        <div className="flex flex-col gap-3.5">
          {/* Always on the page, so it isn't announced as an urgent alert */}
          <Alert role="note">
            <TriangleAlert aria-hidden="true" className="text-primary" />
            <AlertDescription>{t("pendingNotice")}</AlertDescription>
          </Alert>
          <Link href="/#menu" className={cn(buttonVariants(), "w-full")}>
            {t("backToMenu")}
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-4 border-t pt-4">
          <div className="flex items-center justify-between gap-3">
            <p
              role="status"
              className="text-base font-bold text-secondary-foreground"
            >
              {t("total", { total })}
            </p>
            <QuantityInput
              quantity={quantity}
              onQuantityChange={setQuantity}
            />
          </div>
          {/* Does nothing yet, it gets connected when we build the cart */}
          <Button className="w-full">
            {t("addToCart")}
            <ShoppingBag aria-hidden="true" className="size-4.5" />
          </Button>
        </div>
      )}
    </div>
  );
}
