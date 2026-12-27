import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import type { ProductPriceProps } from "@/app/[locale]/(customer)/products/_types/product.types";
import { getCardPrice } from "@/app/[locale]/(customer)/products/_utils/product.utils";
import { OldPrice } from "./old-price";

export function ProductPrice({ product }: ProductPriceProps) {
    const t = useTranslations("ProductCard");
    const { price, oldPrice, upcomingPrice, label } = getCardPrice(product);

    if (price === null) {
        return (
            <>
                <Badge variant="neutral" className="hidden h-6.25 rounded-md px-2.5 md:inline-flex">
                    {t("menuPreview")}
                </Badge>
                {t("pricePending")}
            </>
        );
    }

    return (
        <>
            {t(label, { price })}
            {oldPrice !== null && <OldPrice price={oldPrice} />}
            {upcomingPrice !== null && (
                <span className="w-full rounded-md bg-warning-surface px-2.5 py-1.5 text-warning">
                    {t("afterDiscount", { price: t(label, { price: upcomingPrice }) })}
                </span>
            )}
        </>
    );
}
