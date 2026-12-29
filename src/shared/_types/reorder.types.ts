import type { NewCartItem } from "@/app/[locale]/(customer)/cart/_types/cart.types";
import type { OrderItem, OrderItemExtra, Product } from "@/generated/prisma/client";

export type SavedOrderItem = Pick<
  OrderItem,
  | "productId"
  | "variantId"
  | "productNameAr"
  | "productNameEn"
  | "variantNameAr"
  | "weightGrams"
  | "quantity"
  | "customerNotes"
> & {
  extras: Pick<OrderItemExtra, "extraProductId" | "quantityPerItem">[];
};

// No prices, the cart takes them from today's menu
export type ReorderItems = {
  items: NewCartItem[];
  unavailable: Pick<Product, "nameAr" | "nameEn">[];
};
