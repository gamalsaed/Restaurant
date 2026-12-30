import { useFormatter, useLocale, useTranslations } from "next-intl";
import type { AdminProduct } from "@/shared/_types/admin-products.types";
import { getPriceFormat } from "../../orders/_utils/orders-table.utils";
import { getPriceSummary } from "../_utils/products.utils";

export function useProductFormat(currency: string) {
  const t = useTranslations("Admin.Products");
  const isEnglish = useLocale() === "en";
  const format = useFormatter();
  const formatAmount = (amount: number) => format.number(amount, getPriceFormat(amount));
  const formatPrice = (amount: number) => t("price", { amount: formatAmount(amount), currency });

  return {
    getName: ({ nameAr, nameEn }: { nameAr: string; nameEn: string | null }) =>
      (isEnglish && nameEn) || nameAr,
    formatPrice,
    // Null when nobody knows the price
    getPrice: (product: AdminProduct) => {
      const { range } = getPriceSummary(product);
      if (!range) return null;
      const price =
        range.min === range.max
          ? formatPrice(range.min)
          : t("priceRange", { min: formatAmount(range.min), max: formatAmount(range.max), currency });
      return product.pricingType === "WEIGHT" ? t("perKilo", { price }) : price;
    },
  };
}
