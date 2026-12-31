import { useTranslations } from "next-intl";
import { useController, useWatch } from "react-hook-form";
import { hasOwnPrice, toLatinDigits } from "@/shared/_schemas/admin-products.schema";
import { useProductFormat } from "../_hooks/use-product-format";
import type { ProductDiscountProps } from "../_types/products.types";
import { DiscountFields } from "./discount-fields";

const toNumber = (price?: string | null) => {
  const amount = Number(toLatinDigits(price?.trim() ?? ""));
  return amount > 0 ? amount : null;
};

// The discount inside the product's form. It's saved with everything else.
// Apart from the form, because it follows every price the admin types
export function ProductDiscount({ control, product, currency }: ProductDiscountProps) {
  const t = useTranslations("Admin.Products.Discount");
  const { getName } = useProductFormat(currency);
  const { field: percent } = useController({ control, name: "discountPercent" });
  const { field: startsNow } = useController({ control, name: "clearDiscountDates" });
  const [kind, basePrice, variants] = useWatch({ control, name: ["kind", "basePrice", "variants"] });

  // A combo has its own price already. One from before that rule can only lose its discount
  if (kind === "COMBO" && product?.discountPercent == null) return null;

  return (
    <fieldset className="flex min-w-0 flex-col gap-3 border-t pt-5">
      <legend className="float-start font-bold">{t("title")}</legend>
      <p className="clear-both text-xs text-muted-foreground">{t(kind === "ADDON" ? "addonHint" : "extrasHint")}</p>
      <DiscountFields
        value={percent.value}
        onChange={percent.onChange}
        startsNow={!!startsNow.value}
        onStartsNowChange={startsNow.onChange}
        product={product}
        offers={
          hasOwnPrice(kind)
            ? [{ price: toNumber(basePrice) }]
            : variants.map((choice) => ({
                name: getName({ nameAr: choice.nameAr, nameEn: choice.nameEn ?? null }),
                price: toNumber(choice.price),
              }))
        }
        isPerKilo={kind === "WEIGHT"}
        currency={currency}
        canSet={kind !== "COMBO"}
      />
    </fieldset>
  );
}
