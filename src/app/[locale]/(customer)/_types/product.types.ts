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

export type ProductFormProps = {
    product: Product;
};

export type QuantityInputProps = {
    quantity: number;
    onQuantityChange: (quantity: number) => void;
};
