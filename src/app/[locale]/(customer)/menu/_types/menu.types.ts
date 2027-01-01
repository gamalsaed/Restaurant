import type { RefObject } from "react";
import type { Category, Product } from "@/app/[locale]/(customer)/products/_types/product.types";

export type MenuSectionProps = {
    products: Product[];
    categories: Category[];
};

export type MenuProps = MenuSectionProps & {
    category: string | null;
};

export type ProductFiltersProps = {
    categories: Category[];
    category: string | null;
    onCategoryChange: (slug: string | null) => void;
    search: string;
    onSearchChange: (search: string) => void;
    // Marks where the category buttons are when nothing is scrolled
    topRef: RefObject<HTMLDivElement | null>;
};

export type EmptyMenuProps = {
    // The home page already has its own h1
    heading: "h1" | "h2";
};
