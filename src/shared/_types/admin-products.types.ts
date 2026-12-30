// Types only, so client components can import this file
import type { PricingType, ProductStatus, VariantType } from "@/generated/prisma/enums";
import type { DataTablePageInfo } from "./data-table.types";

// What the admin picks. The database keeps it as pricingType, variantType and isAddon.
// OTHER is a product with choices that are not bread or a size, it can't be picked for a new one
export type ProductKind = "SANDWICH" | "PLATE" | "FIXED" | "ADDON" | "WEIGHT" | "OTHER";

export type AdminProductVariant = {
  id: string;
  nameAr: string;
  nameEn: string | null;
  // The full price of this choice, like "25.00". Null when nobody knows it yet
  price: string | null;
  priceVerified: boolean;
  isAvailable: boolean;
};

export type AdminProduct = {
  id: string;
  sku: string;
  slug: string;
  nameAr: string;
  nameEn: string | null;
  descriptionAr: string | null;
  descriptionEn: string | null;
  imageUrl: string | null;
  category: { id: string; nameAr: string; nameEn: string | null; isActive: boolean };
  kind: ProductKind;
  pricingType: PricingType;
  variantType: VariantType | null;
  isAddon: boolean;
  // Per unit or per kilo, like "164.00". Null when it's unknown or the choices have the prices
  basePrice: string | null;
  priceVerified: boolean;
  // Without the archived ones
  variants: AdminProductVariant[];
  // Four separate things. A published product can be unavailable
  status: ProductStatus;
  isAvailable: boolean;
  isFeatured: boolean;
  // The place in its category, 1 is the first
  displayOrder: number;
  // False once the product has choices, a combo or a link that depends on its kind
  canChangeKind: boolean;
  // How many products offer this one as an extra
  extraForCount: number;
  // ISO date in UTC
  updatedAt: string;
};

// An add-on another product can offer. It keeps its own price
export type AdminProductExtra = {
  id: string;
  nameAr: string;
  nameEn: string | null;
  price: string | null;
  // False when customers can't get it now, like when it's unavailable or archived
  isReady: boolean;
};

// Everything the form needs. The list leaves the extras out
export type AdminProductDetails = AdminProduct & {
  extras: AdminProductExtra[];
};

export type ProductConflictCode =
  | "PRODUCT_CHANGED"
  | "PRODUCT_ARCHIVED"
  | "PRODUCT_KIND_LOCKED"
  | "PRODUCT_IN_COMBO"
  | "PRODUCT_PRICE_MISSING"
  | "PRODUCT_NOT_READY"
  | "PRODUCT_NEEDS_CHOICE"
  | "CHOICES_CHANGED"
  | "CHOICE_NAME_TAKEN"
  | "CHOICE_IN_COMBO"
  | "EXTRA_UNAVAILABLE"
  | "CATEGORY_UNAVAILABLE";

export type ProductAction = "verify-price" | "publish" | "archive";

export type AdminProductsPage = {
  data: AdminProduct[];
  pagination: DataTablePageInfo;
};

export type AdminProductsResponse = AdminProductsPage & { success: true };

export type AdminProductResponse = {
  success: true;
  data: AdminProductDetails;
};

export type ProductExtrasResponse = {
  success: true;
  data: AdminProductExtra[];
};

export type ProductImageResponse = {
  success: true;
  data: { imageUrl: string };
};

// How many products got the add-on now
export type LinkAllResponse = { success: true; data: { linked: number } };
