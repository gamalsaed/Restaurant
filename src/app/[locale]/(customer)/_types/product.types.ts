import type {
    Category as PrismaCategory,
    Product as PrismaProduct,
} from "../../../../../generated/prisma/client";

// Fields come from Prisma, so a schema change shows up here as a type error
export type Category = Pick<PrismaCategory, "slug" | "nameAr" | "nameEn">;

export type Product = Pick<
    PrismaProduct,
    | "slug"
    | "nameAr"
    | "nameEn"
    | "descriptionAr"
    | "descriptionEn"
    | "imageUrl"
    | "pricingType"
    | "priceVerified"
    | "isFeatured"
> & {
    // Prisma returns a Decimal, which can't be passed to client components
    basePrice: number | null;
    category: Pick<Category, "slug">;
};

// Goes away with the sample data in product.service.ts
export type SampleProduct = Pick<
    Product,
    "slug" | "category" | "nameAr" | "nameEn" | "descriptionAr" | "descriptionEn"
> &
    Partial<Product>;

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
