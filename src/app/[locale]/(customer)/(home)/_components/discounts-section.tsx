"use client";

import { useTranslations } from "next-intl";
import { useContext } from "react";
import { DiscountContext } from "@/app/[locale]/(customer)/_components/discount-provider";
import { ProductCard } from "@/app/[locale]/(customer)/_components/product-card";
import { getDiscountStatus } from "@/app/[locale]/(customer)/products/_utils/product.utils";
import type { DiscountsSectionProps } from "../_types/home.types";
import { HomeSection } from "./home-section";

// In the browser, so a product leaves the list when its discount ends
export function DiscountsSection({ products }: DiscountsSectionProps) {
    const t = useTranslations("HomePage");
    const now = useContext(DiscountContext);

    const discounts = products.filter(
        ({ discountStartsAt, discountEndsAt }) =>
            getDiscountStatus(discountStartsAt, discountEndsAt, now) !== "EXPIRED",
    );
    if (discounts.length === 0) return null;

    return (
        <HomeSection title={t("discounts")}>
            <ul className="grid grid-cols-2 gap-2.5 md:gap-4 lg:grid-cols-4">
                {discounts.map((product) => (
                    <li key={product.slug}>
                        <ProductCard product={product} />
                    </li>
                ))}
            </ul>
        </HomeSection>
    );
}
