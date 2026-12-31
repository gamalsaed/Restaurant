// Types only, so client components can import this file
import type { ComboAction, ComboStop, PricingType, ProductStatus, VariantType } from "@/generated/prisma/enums";
import type { DataTablePageInfo } from "./data-table.types";

// What the admin picks. The database keeps it as pricingType, variantType and isAddon.
// OTHER is a product with choices that are not bread or a size, it can't be picked for a new one.
// COMBO is a fixed price for several products, it has a page of its own
export type ProductKind = "SANDWICH" | "PLATE" | "FIXED" | "ADDON" | "WEIGHT" | "OTHER" | "COMBO";

// Why a combo can't have this product now
export type ComponentProblem =
  | "NOT_ALLOWED"
  | "ARCHIVED"
  | "NOT_PUBLISHED"
  | "UNAVAILABLE"
  | "CATEGORY_OFF"
  | "CHOICE_GONE"
  | "CHOICE_UNAVAILABLE"
  | "NO_PRICE";

export type ComboComponent = {
  productId: string;
  // Only for a product with choices
  variantId: string | null;
  quantity: number;
  nameAr: string;
  nameEn: string | null;
  variantNameAr: string | null;
  variantNameEn: string | null;
  // Null when it can be sold
  problem: ComponentProblem | null;
};

// Saved with each combo event, so an old notification still says what was missing then
export type MissingComponent = Omit<ComboComponent, "quantity" | "problem"> & { reason: ComponentProblem };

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
  // Set when a missing item took the combo off the menu. Only an admin can start it again
  comboStop: ComboStop | null;
  // Off the price of the product or its choices, not off its extras. Without dates it's always on
  discountPercent: number | null;
  discountStartsAt: string | null;
  discountEndsAt: string | null;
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
  // Empty for anything but a combo
  comboItems: ComboComponent[];
  // The last thing that happened to the combo. A decision about it sends this id back
  comboEvent: { id: number; action: ComboAction } | null;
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
  | "CATEGORY_UNAVAILABLE"
  | "DISCOUNT_NOT_ALLOWED"
  | "DISCOUNT_TOO_BIG"
  | "COMBO_NOT_READY"
  | "COMBO_COMPONENT_UNAVAILABLE"
  | "COMBO_PRICES_CHANGED"
  | "COMBO_STATE_CHANGED";

export type ProductAction = "verify-price" | "publish" | "archive" | "reactivate" | "keep-off";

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
