import { getCartLines, getUnavailableItems } from "@/app/[locale]/(customer)/cart/_utils/cart.utils";
import type { CartItem } from "@/app/[locale]/(customer)/cart/_types/cart.types";
import type { DiscountedProduct } from "@/app/[locale]/(customer)/products/_types/product.types";
import type { Address } from "@/shared/_types/address.types";
import type { CheckoutSchemaType } from "../_schema/checkout.schema";
import type { OrderSummaryLine } from "../_types/checkout.types";

// Browser only. Nothing writes this key yet, it should hold the same items as the cart
function getUnsignedUserItems(): CartItem[] {
  return JSON.parse(localStorage.getItem("unSignedUserCart") ?? "[]");
}

export function getCheckoutItems(contextItems: CartItem[], serverItems: CartItem[]) {
  if (contextItems.length > 0) return contextItems;
  if (serverItems.length > 0) return serverItems;
  return getUnsignedUserItems();
}

// The same rule as the cart, so both agree on what can be ordered and what it costs
export function getSummary(
  items: CartItem[],
  products: DiscountedProduct[],
  isEnglish: boolean,
): { lines: OrderSummaryLine[]; hasUnavailable: boolean } {
  const cartLines = getCartLines(items, products);
  return {
    lines: cartLines.map(({ item, product, unitPrice }) => ({
      id: item.id,
      name: (isEnglish && product.nameEn) || product.nameAr,
      quantity: item.quantity,
      total: unitPrice * item.quantity,
    })),
    hasUnavailable: getUnavailableItems(items, cartLines).length > 0,
  };
}

export function getOrderTotal(lines: OrderSummaryLine[], deliveryFee: number | null) {
  return lines.reduce((sum, line) => sum + line.total, deliveryFee ?? 0);
}

export function getFormValues(address?: Address): CheckoutSchemaType {
  return {
    addressId: address?.id ?? "",
    buildingNumber: address?.buildingNumber ?? "",
    floor: address?.floor ?? "",
    apartment: address?.apartment ?? "",
    deliveryNotes: address?.deliveryNotes ?? "",
    landmark: address?.landmark ?? "",
  };
}
