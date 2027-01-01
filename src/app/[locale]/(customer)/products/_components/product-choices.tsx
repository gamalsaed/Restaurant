"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { cn } from "cn";
import { Card } from "@/components/ui/card";
import type { ProductChoicesProps, ProductOption } from "../_types/product.types";
import { supportedWeights } from "../_utils/product.utils";
import { ProductForm } from "./product-form";
import { ProductPhoto } from "./product-photo";

// The product page and the window over the menu both show this.
// Keeps the chosen option here, because the photo and the form both need it
export function ProductChoices({
  product,
  category,
  editedItem,
  isOverlay = false,
  onSaved,
}: ProductChoicesProps) {
  const t = useTranslations("ProductPage");
  const isEnglish = useLocale() === "en";
  // The window opens over a page that already has its own h1
  const Title = isOverlay ? "h2" : "h1";

  const isByWeight = product.pricingType === "WEIGHT";
  const options: ProductOption[] = isByWeight
    ? supportedWeights.map((grams) => ({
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
    editedItem?.variantId ??
      editedItem?.weightGrams?.toString() ??
      // The card shows the price of one kilo, so start with one kilo
      (isByWeight ? "1000" : options.find((option) => option.isAvailable)?.id),
  );

  const option = options.find((option) => option.id === selected);
  const variant = product.variants.find((variant) => variant.id === selected);

  return (
    // The design keeps the photo on the left in both languages
    <div
      className={cn(
        "grid items-start md:grid-cols-[3fr_4fr] md:rtl:grid-cols-[4fr_3fr]",
        isOverlay ? "gap-2 md:gap-6" : "mt-2 gap-3 md:mt-4 md:gap-5",
      )}
    >
      <ProductPhoto
        product={product}
        category={category}
        imageUrl={variant?.imageUrl ?? product.imageUrl}
        isOverlay={isOverlay}
        optionLabel={
          option &&
          t(`optionLabel.${product.variantType ?? "OTHER"}`, {
            name: option.name,
          })
        }
      />

      {/* Visible, or the bar with the button couldn't stick to the bottom of the screen */}
      <Card className="gap-0 overflow-visible p-4 md:p-6">
        {category && (
          <p className="text-xs leading-4.25 font-bold text-primary">
            {(isEnglish && category.nameEn) || category.nameAr}
          </p>
        )}
        <Title className="mt-1.5 text-[28px] leading-10.25 font-black md:text-[40px] md:leading-14.5">
          {(isEnglish && product.nameEn) || product.nameAr}
        </Title>
        <p className="mt-1.5 text-[15px] leading-5.5 text-muted-foreground">
          {(isEnglish && product.descriptionEn) || product.descriptionAr}
        </p>
        <ProductForm
          product={product}
          editedItem={editedItem}
          options={options}
          selected={selected}
          onSelectedChange={setSelected}
          isOverlay={isOverlay}
          onSaved={onSaved}
        />
      </Card>
    </div>
  );
}
