import type {
  Notification as PrismaNotification,
  NotificationType,
} from "@/generated/prisma/client";

export type Notification = Pick<PrismaNotification, "id" | "readAt"> & {
  // The other types are for the restaurant and the drivers
  type: Extract<
    NotificationType,
    | "NEW_ORDER"
    | "ORDER_ACCEPTED"
    | "ORDER_REJECTED"
    | "ORDER_CANCELLED"
    | "ORDER_OUT_FOR_DELIVERY"
    | "ORDER_DELIVERED"
    | "DELIVERY_FAILED"
  >;
  orderNumber: number;
};
