import type { ReactNode } from "react";
import type { Product } from "@/app/[locale]/(customer)/products/_types/product.types";
import type { Address } from "@/shared/_types/address.types";

// Plain values, so a cart and a saved order can both be shown
export type OrderSummaryLine = {
  id: string;
  name: string;
  quantity: number;
  total: number;
};

export type OrderSummaryProps = {
  lines: OrderSummaryLine[];
  deliveryFee: number | null;
  // The confirm button on checkout, nothing on the accepted and rejected pages
  children?: ReactNode;
};

export type CheckoutContentProps = {
  products: Product[];
  // Undefined for guests
  userId: string | undefined;
};

export type CheckoutFormProps = {
  lines: OrderSummaryLine[];
  // Something in the cart can't be ordered now, so the order can't be confirmed
  hasUnavailable: boolean;
  addresses: Address[];
};
