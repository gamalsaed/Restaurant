import type {
  DeliveryAttempt,
  Order,
  OrderAddress,
  OrderItem,
  OrderItemExtra,
  User,
} from "@/generated/prisma/client";

export type CustomerOrderAddress = Pick<
  OrderAddress,
  | "formattedAddress"
  | "buildingNumber"
  | "floor"
  | "apartment"
  | "landmark"
  | "deliveryNotes"
  | "zoneName"
>;

export type CustomerOrderItem = Pick<
  OrderItem,
  | "id"
  | "productNameAr"
  | "productNameEn"
  | "variantNameAr"
  | "variantNameEn"
  | "weightGrams"
  | "quantity"
  | "customerNotes"
> & {
  // Money is text like "164.00"
  unitPrice: string;
  lineTotal: string;
  extras: (Pick<OrderItemExtra, "nameAr" | "nameEn" | "quantityPerItem"> & {
    unitPrice: string;
  })[];
};

// What the customer is told on top of the status. Times are null when none was saved
export type CustomerOrderStateDetails =
  | { state: "REJECTED" | "CANCELLED"; reason: string | null; at: string | null }
  // Still out for delivery, `at` is when it was sent out again
  | { state: "REASSIGNED"; at: string | null }
  | {
      state: "FAILED_DELIVERY";
      failureReason: DeliveryAttempt["failureReason"];
      at: string | null;
    }
  // Still a failed delivery, the restaurant has closed the case
  | {
      state: "FAILURE_CLOSED";
      failureReason: DeliveryAttempt["failureReason"];
      at: string | null;
      closedAt: string | null;
    };

export type CustomerOrderDetails = Pick<
  Order,
  "id" | "number" | "status" | "paymentMethod" | "paymentStatus" | "couponCode"
> & {
  // The food before the coupon
  subtotal: string;
  // "0.00" without a coupon
  discount: string;
  deliveryFee: string;
  total: string;
  createdAt: string;
  updatedAt: string;
  deliveredAt: string | null;
  deliveryAddress: CustomerOrderAddress | null;
  items: CustomerOrderItem[];
  // Who has the order right now. Only while it's out for delivery with an assigned driver
  currentDriver?: Pick<User, "name" | "phoneNumber">;
  // The same driver under the old name. The screen doesn't read it, the tracking tests still do
  driver?: { name: string; phone: string | null };
  // Only for rejected, cancelled, failed and reassigned orders
  stateDetails?: CustomerOrderStateDetails;
  // Oldest first. It can be incomplete, so `status` above is the current one
  statusHistory: { status: Order["status"]; createdAt: string }[];
};

export type CustomerOrderDetailsResponse = { success: true; data: CustomerOrderDetails };
