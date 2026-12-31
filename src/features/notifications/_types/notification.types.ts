import type { NotificationType } from "@/generated/prisma/client";
import type { NotificationsPage } from "@/shared/_types/notification.types";

export type MarkReadResult = { error: "invalid" | "failed" | null };

// Whose notifications to load. The server still checks the role by itself
export type NotificationAudience = "customer" | "admin" | "driver";

export type NotificationsProps = {
  userId: string;
};

export type NotificationsPopoverProps = NotificationsProps & {
  audience: NotificationAudience;
  // Only changes how the button looks
  variant?: "customer" | "admin";
  viewAllHref: string;
  // The order number goes after it, like /account/orders/1048
  ordersHref: string;
  className?: string;
};

export type NotificationItemProps = NotificationsProps & {
  notification: NotificationsPage["notifications"][number];
  ordersHref: string;
  onOpen?: () => void;
};

// What the sound needs to know, the same for every audience
export type NewNotification = {
  id: string;
  type: NotificationType;
  isRead: boolean;
};

export type NotificationSound = {
  volume: number;
  wave: OscillatorType;
  notes: { frequency: number; start: number; duration: number }[];
};

export type NotificationsErrorProps = {
  error: Error;
  onRetry: () => void;
};
