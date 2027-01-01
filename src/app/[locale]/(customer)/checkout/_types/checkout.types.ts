import type { ReactNode } from "react";
import type { DeliveryQuoteData } from "@/features/delivery-pricing/_types/delivery-pricing.types";
import type { CartItem } from "@/app/[locale]/(customer)/cart/_types/cart.types";
import type { Product } from "@/app/[locale]/(customer)/products/_types/product.types";
import type { VersionedAddress } from "@/shared/_types/address.types";
import type { PlacedOrder } from "@/shared/_types/place-order.types";
import type { CheckoutSchemaType } from "../_schema/checkout.schema";

// Plain values, so a cart and a saved order can both be shown
export type OrderSummaryLine = {
  id: string;
  name: string;
  quantity: number;
  total: number;
};

// What the summary shows about delivery
export type SummaryDelivery = {
  // Missing while it loads, after a failure, and when there is nothing to ask about
  quote?: DeliveryQuoteData;
  isLoading: boolean;
  needsAddress: boolean;
  error: Error | null;
  // An order that got no answer can still be sent again
  canRecover: boolean;
  onRetry: () => void;
};

// The coupon the customer typed, and what is known about it
export type CheckoutCoupon = {
  // Undefined until one is applied
  code?: string;
  // Missing while it loads and when the code can't be used
  discount?: string;
  isLoading: boolean;
  error: Error | null;
  apply: (code: string) => void;
  remove: () => void;
  onRetry: () => void;
};

// What goes with the form when it is sent
export type SubmittedDelivery = {
  // The fee on the screen, the server refuses the order if it is not the real one
  expectedDeliveryFee?: string;
  // The version of the address the customer looked at
  expectedAddressVersion?: string;
  // The food and the discount on the screen, compared like the fee
  expectedSubtotal?: string;
  expectedLineTotals?: string[];
  couponCode?: string;
  expectedDiscount?: string;
  // Why no new order may go yet. One that was sent before still can
  blockedBy?: "noQuote" | "noCoupon" | "DELIVERY_ADDRESS_CHANGED" | "not-found";
};

export type OrderSummaryProps = {
  lines: OrderSummaryLine[];
  // What the coupon takes off, for the screen
  discount?: string;
  delivery: SummaryDelivery;
  // The confirm button on checkout, nothing on the accepted and rejected pages
  children?: ReactNode;
};

export type CheckoutContentProps = {
  products: Product[];
  // Undefined for guests
  userId: string | undefined;
};

export type CheckoutFormProps = {
  // Undefined for guests
  userId?: string;
  // True while an earlier order has no answer
  canRecover?: boolean;
  lines: OrderSummaryLine[];
  // Missing for guests, they have to sign in first
  coupon?: CheckoutCoupon;
  addresses: VersionedAddress[];
  // The last order was refused because of the address
  refusedProblem?: "DELIVERY_ADDRESS_CHANGED" | "not-found";
  onSubmit: (values: CheckoutSchemaType, delivery: SubmittedDelivery) => void;
  // The last error may be about the address that was picked before
  onAddressChange: () => void;
  isPending: boolean;
  // True while something in the cart can't be ordered
  isBlocked: boolean;
  // What stopped the order, shown next to the button
  children?: ReactNode;
};

export type PlaceOrderVariables = SubmittedDelivery & {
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
