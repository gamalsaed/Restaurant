"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Suspense, useContext, useState } from "react";
import { Card } from "@/components/ui/card";
import { CartContext } from "@/shared/providers/cart-provider";
import type {
  ProductCustomizerProps,
  ProductOption,
} from "@/app/[locale]/(customer)/products/_types/product.types";
import { ProductForm } from "./product-form";
import { ProductPhoto } from "./product-photo";

// In grams, the same unit the order saves
const weights = [250, 500, 1000, 1500] as const;

export function ProductCustomizer(props: ProductCustomizerProps) {
  return (
    // The product shows right away, then the link is checked for an item to edit
    <Suspense fallback={<ProductChoices {...props} />}>
      <EditableProduct {...props} />
    </Suspense>
  );
}

function EditableProduct(props: ProductCustomizerProps) {
  const edit = useSearchParams().get("edit");
  const { items } = useContext(CartContext);

  const item = edit === null ? undefined : items[Number(edit)];
  const editedItem =
    item?.productSlug === props.product.slug ? item : undefined;

  // The key makes the form start again with the choices of that item
  return (
    <ProductChoices key={editedItem?.id} {...props} editedItem={editedItem} />
  );
}

// Keeps the chosen option here, because the photo and the form both need it
function ProductChoices({
  product,
  products,
  category,
  children,
  editedItem,
}: ProductCustomizerProps) {
  const t = useTranslations("ProductPage");
  const isEnglish = useLocale() === "en";

  const isByWeight = product.pricingType === "WEIGHT";
  const options: ProductOption[] = isByWeight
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
    editedItem?.variantId ??
      editedItem?.weightGrams?.toString() ??
      // The card shows the price of one kilo, so start with one kilo
      (isByWeight ? "1000" : options.find((option) => option.isAvailable)?.id),
  );

  const option = options.find((option) => option.id === selected);
  const variant = product.variants.find((variant) => variant.id === selected);

  return (
    // The design keeps the photo on the left in both languages
    <div className="mt-2 grid items-start gap-3 md:mt-4 md:grid-cols-[3fr_4fr] md:gap-5 md:rtl:grid-cols-[4fr_3fr]">
      <ProductPhoto
        product={product}
        category={category}
        imageUrl={variant?.imageUrl ?? product.imageUrl}
        optionLabel={
          option &&
          t(`optionLabel.${product.variantType ?? "OTHER"}`, {
            name: option.name,
          })
        }
      />

      <Card className="gap-0 p-4 md:p-6">
        {children}
        <ProductForm
          product={product}
          products={products}
          editedItem={editedItem}
          options={options}
          selected={selected}
          onSelectedChange={setSelected}
        />
      </Card>
    </div>
  );
}
