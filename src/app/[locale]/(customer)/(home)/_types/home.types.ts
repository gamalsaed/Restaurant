import type { Category, Product } from "@/app/[locale]/(customer)/products/_types/product.types";

export type ProductCardProps = {
    product: Product;
};

export type MenuSectionProps = {
    products: Product[];
    categories: Category[];
};

export type ProductFiltersProps = {
    categories: Category[];
    category: string | null;
    onCategoryChange: (slug: string | null) => void;
    search: string;
    onSearchChange: (search: string) => void;
};
