import type { ReactNode } from "react";
import type { CartItem } from "@/app/[locale]/(customer)/cart/_types/cart.types";
import type { Product } from "@/app/[locale]/(customer)/products/_types/product.types";
import type { Address } from "@/shared/_types/address.types";
import type { PlacedOrder } from "@/shared/_types/place-order.types";
import type { CheckoutSchemaType } from "../_schema/checkout.schema";

// Plain values, so a cart and a saved order can both be shown
export type OrderSummaryLine = {
  id: string;
  name: string;
  quantity: number;
  total: number;
  isSample?: boolean;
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
  addresses: Address[];
  onSubmit: (values: CheckoutSchemaType) => void;
  // The last error may be about the address that was picked before
  onAddressChange: () => void;
  isPending: boolean;
  // True while something in the cart can't be ordered
  isBlocked: boolean;
  // What stopped the order, shown next to the button
  children?: ReactNode;
};

export type PlaceOrderVariables = {
  values: CheckoutSchemaType;
  // The real cart, not the summary lines
  items: CartItem[];
  // The customer read the warning about the last order
  isConfirmed?: boolean;
};

export type PlaceOrderResult = {
  order: PlacedOrder;
  // False when some of what was ordered may still be in the cart
  isCartCleared: boolean;
};

export type PlaceOrderErrorProps = {
  error: Error;
  // The error only has the place of the item in the request
  sentItems: CartItem[];
  lines: OrderSummaryLine[];
};

export type MissingItemsAlertProps = {
  count: number;
  onRemove: () => void;
};

export type UnconfirmedOrderDialogProps = {
  open: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};
