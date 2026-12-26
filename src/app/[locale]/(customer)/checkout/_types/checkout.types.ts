import type { ReactNode } from "react";
import type { Address } from "@/generated/prisma/client";
import type { Product } from "@/app/[locale]/(customer)/products/_types/product.types";

export type CheckoutAddress = Pick<
  Address,
  | "id"
  | "label"
  | "formattedAddress"
  | "buildingNumber"
  | "floor"
  | "apartment"
  | "landmark"
  | "deliveryNotes"
> & {
  // Comes from the address zone, null when it has no zone yet
  deliveryFee: number | null;
};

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
  addresses: CheckoutAddress[];
};
