import type { NotificationType } from "@/generated/prisma/client";

// The other types are for the restaurant and the drivers
export type CustomerNotificationType = Extract<
  NotificationType,
  | "NEW_ORDER"
  | "ORDER_ACCEPTED"
  | "ORDER_REJECTED"
  | "ORDER_CANCELLED"
  | "ORDER_OUT_FOR_DELIVERY"
  | "ORDER_DELIVERED"
  | "DELIVERY_FAILED"
  | "ASSIGNMENT_UPDATED"
>;

export type CustomerNotification = {
  id: string;
  type: CustomerNotificationType;
  orderNumber: number;
  isRead: boolean;
};

export type AdminNotification = CustomerNotification & {
  type: "NEW_ORDER";
  orderId: string;
};

export type NotificationsPage = {
  notifications: (CustomerNotification | AdminNotification)[];
  // Counts all of them, not only this page
  unreadCount: number;
  // Null on the last page
  nextCursor: string | null;
};
