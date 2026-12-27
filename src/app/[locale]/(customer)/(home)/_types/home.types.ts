import type { ReactNode } from "react";
import type { Product } from "@/app/[locale]/(customer)/products/_types/product.types";

export type DiscountsSectionProps = {
    products: Product[];
};

export type HomeSectionProps = {
    title: string;
    children: ReactNode;
};
