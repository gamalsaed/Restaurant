import type { ReactNode } from "react";
import type { Product } from "@/app/[locale]/(customer)/products/_types/product.types";
import type { BannerCardProps } from "@/shared/_types/home-content.types";

export type HomeBannersProps = {
    banners: (BannerCardProps & { id: string })[];
};

export type DiscountsSectionProps = {
    products: Product[];
};

export type HomeSectionProps = {
    title: string;
    // A link at the end of the title's line
    action?: ReactNode;
    isCentered?: boolean;
    children: ReactNode;
};
