import type { Product } from "@/app/[locale]/(customer)/products/_types/product.types";
import type {
  DeliveryZone,
  Order,
  OrderAddress,
  OrderItem,
  OrderItemExtra,
} from "@/generated/prisma/client";

// What checkout needs to know about a product, wherever the menu is stored.
// Database ids are null while the menu doesn't have them, never made up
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
  productId: string | null;
  // Null when the category is missing or turned off, then the product can't be ordered
  categoryNameAr: string | null;
  // Published and available. Null means the menu can't tell
  isAvailable: boolean | null;
  variants: (Pick<
    Product["variants"][number],
    "id" | "nameAr" | "nameEn" | "price" | "priceVerified" | "isAvailable"
  > & {
    // The id above is the one in the cart, this one is the database row
    variantId: string | null;
  })[];
  extras: (Pick<Product, "slug" | "nameAr" | "nameEn"> & {
    productId: string | null;
    // Null when it is missing or not confirmed
    price: number | null;
    isAvailable: boolean | null;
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

export type CheckoutPrices = {
  items: CheckoutItem[];
  subtotal: string;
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
