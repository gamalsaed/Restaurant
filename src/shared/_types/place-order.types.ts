import type { Order } from "@/generated/prisma/client";
import type { CheckoutRequest } from "./checkout.types";

export type PlaceOrderRequest = CheckoutRequest & {
  submissionKey: string;
  manual?: {
    operatorId: string;
    source: "PHONE" | "WHATSAPP" | "IN_STORE";
    phoneNumber: string;
    guest?: { id?: string; name: string; phoneNumber: string };
    destination: { formattedAddress: string; latitude: number; longitude: number; version: string };
  };
  // Never used as the fee, only compared with it
  expectedDeliveryFee?: string;
  expectedSubtotal?: string;
  expectedLineTotals?: string[];
  couponCode?: string;
  expectedDiscount?: string;
  // The version of the saved address the customer looked at
  expectedAddressVersion?: string;
};

export type PlacedOrder = Pick<
  Order,
  "id" | "number" | "status" | "paymentMethod" | "paymentStatus" | "couponCode"
> & {
  // Money is text like "164.00"
  subtotal: string;
  discount: string;
  deliveryFee: string;
  total: string;
  createdAt: string;
  // True when this key already had an order, so nothing new was saved
  replayed: boolean;
};

export type PlaceOrderResponse = { success: true; data: PlacedOrder };
