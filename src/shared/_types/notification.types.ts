import type { NotificationType } from "@/generated/prisma/client";
import type { MissingComponent } from "./admin-products.types";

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

export type ComboNotification = {
  id: string;
  type: Extract<NotificationType, "COMBO_STOPPED" | "COMBO_PARTLY_RECOVERED" | "COMBO_READY">;
  comboId: string;
  nameAr: string;
  nameEn: string | null;
  // What was missing when it was sent
  components: MissingComponent[];
  // What was missing in the alert before it and isn't any more. Left out when that isn't known
  recovery?: {
    items: Omit<MissingComponent, "reason">[];
    // True when they can be sold again. False when they may have been taken out of the combo instead
    isBack: boolean;
  };
  // False once something newer happened to the combo, or nobody has to do anything about it
  isCurrent: boolean;
  isRead: boolean;
};

export type NotificationsPage = {
  // Combos are only sent to an admin page that asks for them
  notifications: (CustomerNotification | AdminNotification | ComboNotification)[];
  // Counts all of them, not only this page
  unreadCount: number;
  // Null on the last page
  nextCursor: string | null;
};
