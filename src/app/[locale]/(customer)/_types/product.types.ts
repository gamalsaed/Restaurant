import type { ReactNode } from "react";
import type {
    Category as PrismaCategory,
    Product as PrismaProduct,
    ProductVariant as PrismaProductVariant,
} from "../../../../../generated/prisma/client";

// Fields come from Prisma, so a schema change shows up here as a type error
export type Category = Pick<PrismaCategory, "slug" | "nameAr" | "nameEn">;

// One bread or size choice, its price replaces the product price
export type ProductVariant = Pick<
    PrismaProductVariant,
    "id" | "nameAr" | "nameEn" | "priceVerified" | "isAvailable"
> & {
    price: number | null;
    // Not in Prisma yet, null means use the product photo
    imageUrl: string | null;
};

// An addon like tahini, its price is added on top
export type ProductExtra = Pick<PrismaProduct, "slug" | "nameAr" | "nameEn"> & {
    price: number;
};

export type Product = Pick<
    PrismaProduct,
    | "slug"
    | "nameAr"
    | "nameEn"
    | "descriptionAr"
    | "descriptionEn"
    | "imageUrl"
    | "pricingType"
    | "variantType"
    | "priceVerified"
    | "isFeatured"
> & {
    // Prisma returns a Decimal, which can't be passed to client components
    basePrice: number | null;
    category: Pick<Category, "slug">;
    variants: ProductVariant[];
    extras: ProductExtra[];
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

export type ProductDetailsProps = {
    slug: string;
};

// A bread, size or weight the customer can pick
export type ProductOption = {
    id: string;
    name: string;
    isAvailable: boolean;
};

export type ProductCustomizerProps = {
    product: Product;
    category: Category | undefined;
    children: ReactNode;
};

export type ProductPhotoProps = {
    product: Product;
    category: Category | undefined;
    imageUrl: string | null;
    optionLabel: string | undefined;
};

export type ProductFormProps = {
    product: Product;
    options: ProductOption[];
    selected: string | undefined;
    onSelectedChange: (id: string) => void;
};

export type QuantityInputProps = {
    quantity: number;
    onQuantityChange: (quantity: number) => void;
};
