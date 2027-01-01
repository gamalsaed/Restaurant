import { Pencil, Trash2, UtensilsCrossed } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import { useContext } from "react";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { useRestaurantAvailability } from "@/features/restaurant-availability/_hooks/use-restaurant-availability";
import { CartContext } from "@/shared/providers/cart-provider";
import { QuantityInput } from "@/app/[locale]/(customer)/_components/quantity-input";
import { openProduct, supportedWeights } from "@/app/[locale]/(customer)/products/_utils/product.utils";
import type { CartItemCardProps } from "../_types/cart.types";
import { getItemKey } from "../_utils/cart.utils";

export function CartItemCard({ item, product, unitPrice, editsOnPage }: CartItemCardProps) {
  const t = useTranslations("CartPage");
  const tProduct = useTranslations("ProductPage");
  const isEnglish = useLocale() === "en";
  const { setQuantity, removeItem } = useContext(CartContext);
  const { isOpen } = useRestaurantAvailability();

  const name = (isEnglish && product?.nameEn) || product?.nameAr || t("unavailable.unknownName");
  const variant = product?.variants.find(({ id }) => id === item.variantId);
  const imageUrl = variant?.imageUrl ?? product?.imageUrl;

  const choices = (product?.extras ?? [])
    .filter((extra) => item.extraSlugs.includes(extra.slug))
    .map((extra) => (isEnglish && extra.nameEn) || extra.nameAr);
  if (variant) {
    choices.unshift(
      tProduct(`optionLabel.${product?.variantType ?? "OTHER"}`, {
        name: (isEnglish && variant.nameEn) || variant.nameAr,
      }),
    );
  }
  // An old saved cart can have a weight we no longer sell, and that one has no name
  const weight = supportedWeights.find((grams) => grams === item.weightGrams);
  if (weight) {
    choices.unshift(tProduct(`weights.${weight}`));
  }

  return (
    <Card className="shrink-0 gap-4 p-4 md:gap-3.5 md:p-6">
      <h2 className="text-xl leading-7.5 font-black wrap-anywhere md:text-[22px] md:leading-8">{name}</h2>

      <div className="flex items-center gap-3.5">
        <div className="relative flex h-19 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted text-muted-foreground md:h-22 md:w-27.5">
          {imageUrl ? (
            <Image
              src={imageUrl}
              alt=""
              fill
              sizes="110px"
              className="object-cover"
            />
          ) : (
            <UtensilsCrossed aria-hidden="true" className="size-6" />
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-0.5 text-[13px] leading-5">
          {choices.length > 0 && (
            <p className="text-[15px] leading-5.5 font-bold">
              {choices.join(" • ")}
            </p>
          )}
          {item.customerNotes && (
            <p className="wrap-anywhere text-muted-foreground">
              {t("notes", { notes: item.customerNotes })}
            </p>
          )}
          {unitPrice === null ? (
            <>
              <p className="text-muted-foreground">
                {t("unavailable.quantity", { quantity: item.quantity })}
              </p>
              <Badge variant="error">{t("unavailable.badge")}</Badge>
            </>
          ) : (
            <p className="text-[15px] leading-5.5 font-extrabold text-primary">
              {t("unitPrice", { price: unitPrice })}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-x-2 gap-y-3 border-t pt-3.5">
        <Button
          variant="ghost"
          className="min-w-0 px-3"
          aria-label={t("removeProduct", { name })}
          onClick={() => removeItem(item.id)}
        >
          <Trash2 aria-hidden="true" />
          {t("remove")}
        </Button>
        {unitPrice !== null && (
          <>
            <Link
              href={`/products/${item.productSlug}?edit=${getItemKey(item)}`}
              onNavigate={(event) => {
                if (!editsOnPage) return;
                event.preventDefault();
                openProduct(item.productSlug, getItemKey(item));
              }}
              aria-label={t("editProduct", { name })}
              className={cn(buttonVariants({ variant: "ghost" }), "me-auto min-w-0 px-3")}
            >
              <Pencil aria-hidden="true" />
              {t("edit")}
            </Link>
            <QuantityInput
              quantity={item.quantity}
              canIncrease={isOpen}
              onQuantityChange={(quantity) => {
                if (isOpen || quantity < item.quantity) setQuantity(item.id, quantity);
              }}
            />
          </>
        )}
      </div>
    </Card>
  );
}
