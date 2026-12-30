import type { NewCartItem } from "@/app/[locale]/(customer)/cart/_types/cart.types";
import type { OrderItem, OrderItemExtra, Product } from "@/generated/prisma/client";

export type SavedOrderItem = Pick<
  OrderItem,
  | "productId"
  | "variantId"
  | "productNameAr"
  | "productNameEn"
  | "variantNameAr"
  | "variantNameEn"
  | "weightGrams"
  | "quantity"
  | "customerNotes"
> & {
  extras: Pick<OrderItemExtra, "extraProductId" | "quantityPerItem">[];
  // A Prisma Decimal. Only its two decimal text is needed
  lineTotal: { toFixed(decimalPlaces: number): string };
};

// Only to tell the customer, the cart never takes a price from here
export type ReorderPriceChange = Pick<
  SavedOrderItem,
  "variantNameAr" | "variantNameEn" | "weightGrams" | "quantity"
> &
  Pick<Product, "nameAr" | "nameEn"> & {
    // Its place in `items`
    itemIndex: number;
    // Line totals like "164.00", with extras and quantity, without delivery
    previousTotal: string;
    currentTotal: string;
  };

// The cart takes its prices from today's menu
export type ReorderItems = {
  items: NewCartItem[];
  unavailable: Pick<Product, "nameAr" | "nameEn">[];
  // Missing when every price is the same as before
  priceChanges?: ReorderPriceChange[];
};
