import type {
  ComboNotification,
  NotificationsPage,
} from "@/shared/_types/notification.types";

type OrderNotification = Exclude<NotificationsPage["notifications"][number], ComboNotification>;

// Where its words are. The same type says something else to the restaurant than to the customer
export function getMessageKey(notification: OrderNotification) {
  if ("createdAt" in notification) return `driver.${notification.type}` as const;
  if (!("orderId" in notification)) return `types.${notification.type}` as const;
  if (notification.type === "NEW_ORDER") return "adminNewOrder" as const;
  return `adminOutcomes.${notification.type}` as const;
}
