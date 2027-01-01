import type { CheckoutInputItem } from "../_schemas/checkout.schema";

export type CouponPreviewRequest = {
  // From requireCustomer, never from the request
  customerId: string;
  couponCode: string;
  items: CheckoutInputItem[];
};

// Money is text like "164.00"
export type CouponPreview = {
  couponCode: string;
  subtotal: string;
  discount: string;
};

export type CouponPreviewResponse = { success: true; data: CouponPreview };
