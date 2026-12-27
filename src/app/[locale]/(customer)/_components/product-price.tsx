import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import type { ProductCardProps } from "@/app/[locale]/(customer)/products/_types/product.types";
import { getCardPrice } from "@/app/[locale]/(customer)/products/_utils/product.utils";
import { OldPrice } from "./old-price";

export function ProductPrice({ product }: ProductCardProps) {
    const t = useTranslations("ProductCard");
    const { price, oldPrice, label } = getCardPrice(product);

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
        </>
    );
}
