import type {
  Order,
  OrderAddress,
  OrderItem,
  OrderItemExtra,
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

export type CustomerOrderDetails = Pick<
  Order,
  "id" | "number" | "status" | "paymentMethod" | "paymentStatus"
> & {
  subtotal: string;
  deliveryFee: string;
  total: string;
  createdAt: string;
  updatedAt: string;
  deliveredAt: string | null;
  deliveryAddress: CustomerOrderAddress | null;
  items: CustomerOrderItem[];
  // Only while a driver has the order. Their phone is private, so it is never here
  driver?: { name: string };
  // Oldest first. It can be incomplete, so `status` above is the current one
  statusHistory: { status: Order["status"]; createdAt: string }[];
};

export type CustomerOrderDetailsResponse = { success: true; data: CustomerOrderDetails };
