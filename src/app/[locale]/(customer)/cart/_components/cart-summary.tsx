import { useLocale, useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import type { Product } from "@/app/[locale]/(customer)/products/_types/product.types";
import type { CartItem, CartLine, CartSummaryProps } from "../_types/cart.types";

// Same formula as lineTotal in the OrderItem table, for one piece.
// The product page uses it too, so both always show the same price
export function getUnitPrice(
  product: Product,
  variantId: string | null,
  weightGrams: number | null,
  extraSlugs: string[],
) {
  // A bread or size has its own price, everything else uses the product price
  const { price, priceVerified } =
    product.pricingType === "VARIANT"
      ? (product.variants.find((variant) => variant.id === variantId) ?? {
          price: null,
          priceVerified: false,
        })
      : { price: product.basePrice, priceVerified: product.priceVerified };
  if (!priceVerified || price === null) return null;

  const extrasPrice = product.extras
    .filter((extra) => extraSlugs.includes(extra.slug))
    .reduce((sum, extra) => sum + extra.price, 0);

  return (
    (weightGrams === null ? price : (price * weightGrams) / 1000) + extrasPrice
  );
}

// The cart only saves the choices, so get the name and price from the menu
export function getCartLines(items: CartItem[], products: Product[]): CartLine[] {
  return items.flatMap((item) => {
    const product = products.find(({ slug }) => slug === item.productSlug);
    if (!product) return [];

    const { variantId, weightGrams, extraSlugs } = item;
    const unitPrice = getUnitPrice(product, variantId, weightGrams, extraSlugs);
    return unitPrice === null ? [] : [{ item, product, unitPrice }];
  });
}

export function CartSummary({ lines, children }: CartSummaryProps) {
  const t = useTranslations("CartPage");
  const isEnglish = useLocale() === "en";

  const total = lines.reduce(
    (sum, { item, unitPrice }) => sum + unitPrice * item.quantity,
    0,
  );

  return (
    <Card className="shrink-0 gap-3 p-4 md:p-5.5">
      <h2 className="text-[21px] leading-7.5 font-bold">{t("summary")}</h2>
      <dl className="flex flex-col gap-3">
        {lines.map(({ item, product, unitPrice }) => (
          <div key={item.id} className="flex justify-between gap-4">
            <dt className="text-muted-foreground">
              {t("summaryItem", {
                quantity: item.quantity,
                name: (isEnglish && product.nameEn) || product.nameAr,
              })}
            </dt>
            <dd className="shrink-0 font-bold text-secondary-foreground">
              {t("price", { price: unitPrice * item.quantity })}
            </dd>
          </div>
        ))}
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">{t("delivery")}</dt>
          <dd>{t("deliveryPending")}</dd>
        </div>
        <Separator />
        <div className="flex justify-between gap-4 font-bold">
          <dt>{t("total")}</dt>
          <dd role="status" className="shrink-0 text-secondary-foreground">
            {t("price", { price: total })}
          </dd>
        </div>
      </dl>
      <p className="text-xs text-muted-foreground">{t("sampleData")}</p>
      {children}
    </Card>
  );
}
