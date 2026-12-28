import type { CustomerNotification } from "@/shared/_types/notification.types";

export type MarkReadResult = { error: "invalid" | "failed" | null };

export type NotificationsProps = {
  userId: string;
};

export type NotificationItemProps = NotificationsProps & {
  notification: CustomerNotification;
  onOpen?: () => void;
};

export type NotificationsErrorProps = {
  error: Error;
  onRetry: () => void;
};
