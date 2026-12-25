import type { Product as PrismaProduct } from "../../../../../generated/prisma/client";

// Fields come from Prisma, so a schema change shows up here as a type error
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
> & {
    // Prisma returns a Decimal, which can't be passed to client components
    basePrice: number | null;
};
