import type { Product } from "@/app/[locale]/(customer)/products/_types/product.types";
import type {
  Coupon,
  DeliveryZone,
  Order,
  OrderAddress,
  OrderItem,
  OrderItemExtra,
  Prisma,
} from "@/generated/prisma/client";

// What checkout needs to know about a product
export type CheckoutProduct = Pick<
  Product,
  | "slug"
  | "nameAr"
  | "nameEn"
  | "pricingType"
  | "basePrice"
  | "priceVerified"
  | "discountPercent"
  | "discountStartsAt"
  | "discountEndsAt"
> & {
  productId: string;
  // Null when the category is missing or turned off, then the product can't be ordered
  categoryNameAr: string | null;
  // Published and available
  isAvailable: boolean;
  // A coupon doesn't apply to combos
  isCombo: boolean;
  variants: (Pick<
    Product["variants"][number],
    "id" | "nameAr" | "nameEn" | "price" | "priceVerified" | "isAvailable"
  > & {
    // The id above is the one in the cart, this one is the database row
    variantId: string;
  })[];
  extras: (Pick<Product, "slug" | "nameAr" | "nameEn"> & {
    productId: string;
    // Null when it is missing or not confirmed
    price: number | null;
    isAvailable: boolean;
  })[];
};

// Money is text like "164.00", so nothing is lost on the way to a Decimal column.
// Other fields are named like the order tables that save them

export type CheckoutItemExtra = Pick<
  OrderItemExtra,
  "extraProductId" | "nameAr" | "nameEn" | "quantityPerItem"
> & {
  slug: string;
  unitPrice: string;
};

export type CheckoutItem = Pick<
  OrderItem,
  | "productId"
  | "variantId"
  | "productNameAr"
  | "productNameEn"
  | "categoryNameAr"
  | "variantNameAr"
  | "variantNameEn"
  | "quantity"
  | "weightGrams"
  | "customerNotes"
> & {
  productSlug: string;
  // After the discount and before extras. The price of one kilo for weight products
  unitPrice: string;
  // Already has the weight, extras and quantity in it
  lineTotal: string;
  extras: CheckoutItemExtra[];
};

export type CouponTerms = Pick<Coupon, "type" | "value" | "maxDiscount" | "minimumOrder">;

export type CheckoutPrices = {
  items: CheckoutItem[];
  // The food before the coupon
  subtotal: string;
  // What the coupon takes off the food, "0.00" without one
  discount: string;
  deliveryFee: string;
  total: string;
};

// Server only, it has private customer data.
// True only for the moment it was made, so check again before saving an order
export type CheckoutResult = CheckoutPrices &
  Pick<Order, "customerId" | "customerName" | "customerPhone" | "paymentMethod"> & {
    deliveryAddress: Pick<
      OrderAddress,
      | "formattedAddress"
      | "buildingNumber"
      | "floor"
      | "apartment"
      | "landmark"
      | "deliveryNotes"
    > & {
      latitude: number;
      longitude: number;
    };
    zone: Pick<DeliveryZone, "id" | "nameAr" | "nameEn">;
  };

export type CheckoutRequest = {
  // From requireCustomer, never from the request
  customerId: string;
  // As it came from the client, the service checks it
  input: unknown;
};

export type CheckoutOptions = {
  destination?: { formattedAddress: string; latitude: number; longitude: number; version: string };
  guest?: { name: string; phoneNumber: string };
  // From the delivery quote. Without it the zone's fee is used
  deliveryFee?: Prisma.Decimal;
  // The saved address has to still be at every one of these
  addressVersions?: string[];
  // From requireCoupon, which checks if it can be used at all
  coupon?: CouponTerms;
};
