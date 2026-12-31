import type { Order } from "@/generated/prisma/client";
import type { CheckoutRequest } from "./checkout.types";

export type PlaceOrderRequest = CheckoutRequest & {
  submissionKey: string;
  // Never used as the fee, only compared with it
  expectedDeliveryFee?: string;
  // The version of the saved address the customer looked at
  expectedAddressVersion?: string;
};

export type PlacedOrder = Pick<
  Order,
  "id" | "number" | "status" | "paymentMethod" | "paymentStatus"
> & {
  // Money is text like "164.00"
  subtotal: string;
  deliveryFee: string;
  total: string;
  createdAt: string;
  // True when this key already had an order, so nothing new was saved
  replayed: boolean;
};

export type PlaceOrderResponse = { success: true; data: PlacedOrder };
