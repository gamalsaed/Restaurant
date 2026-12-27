import { useTranslations } from "next-intl";
import type { OldPriceProps } from "@/app/[locale]/(customer)/products/_types/product.types";

export function OldPrice({ price }: OldPriceProps) {
    const t = useTranslations("ProductCard");

    return (
        // The font draws its own line too high, so draw it through the middle of the number
        <del className="relative font-normal text-muted-foreground no-underline after:absolute after:inset-x-0 after:top-1/2 after:h-px after:bg-current">
            <span className="sr-only">{t("oldPrice")} </span>
            {t("price", { price })}
        </del>
    );
}
