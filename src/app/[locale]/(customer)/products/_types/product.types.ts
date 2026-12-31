import type { ReactNode } from "react";
import type { CartItem } from "@/app/[locale]/(customer)/cart/_types/cart.types";
import type {
    Category as PrismaCategory,
    Product as PrismaProduct,
    ProductVariant as PrismaProductVariant,
} from "@/generated/prisma/client";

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

// One product inside a combo. The price is for one, before the discount of its own
export type ComboItem = Pick<
    PrismaProduct,
    "nameAr" | "nameEn" | "discountPercent" | "discountStartsAt" | "discountEndsAt"
> & {
    variantNameAr: string | null;
    variantNameEn: string | null;
    quantity: number;
    price: number | null;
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
    | "discountPercent"
    | "discountStartsAt"
    | "discountEndsAt"
> & {
    // Prisma returns a Decimal, which can't be passed to client components
    basePrice: number | null;
    category: Pick<Category, "slug">;
    variants: ProductVariant[];
    extras: ProductExtra[];
    // Only a combo has something in it
    comboItems?: ComboItem[];
};

export type Menu = {
    products: Product[];
    categories: Category[];
};

// A product after checking its discount dates: discountPercent is only set while the discount is on
export type DiscountedProduct = Product & {
    // A discount that hasn't started yet, null when there is none
    upcomingDiscountPercent: number | null;
};

export type ProductCardProps = {
    product: Product;
};

export type ComboContentsProps = {
    product: DiscountedProduct;
    className?: string;
};

export type ProductPriceProps = {
    product: DiscountedProduct;
};

export type DiscountProviderProps = {
    // Both in milliseconds. Changes are the times discounts start or end, the closest first
    serverTime: number;
    changes: number[];
    children: ReactNode;
};

export type OldPriceProps = {
    price: number;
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
    // The whole menu, the cart needs it to show its products
    products: Product[];
    category: Category | undefined;
    // Set when the customer came from "edit" in the cart
    editedItem?: CartItem;
};

export type ProductChoicesProps = Omit<ProductCustomizerProps, "products"> & {
    // True in the window over the menu, false on the product page
    isOverlay?: boolean;
    onSaved: () => void;
};

export type ProductOverlayProps = {
    products: Product[];
    categories: Category[];
};

export type ShownProduct = {
    product: Product;
    editedItem: CartItem | undefined;
};

export type ProductPhotoProps = {
    product: Product;
    category: Category | undefined;
    imageUrl: string | null;
    optionLabel: string | undefined;
    isOverlay: boolean;
};

export type ProductFormProps = {
    product: Product;
    editedItem?: CartItem;
    options: ProductOption[];
    selected: string | undefined;
    onSelectedChange: (id: string) => void;
    isOverlay: boolean;
    onSaved: () => void;
};

export type QuantityInputProps = {
    quantity: number;
    onQuantityChange: (quantity: number) => void;
    // False keeps "less" working but not "more"
    canIncrease?: boolean;
};
