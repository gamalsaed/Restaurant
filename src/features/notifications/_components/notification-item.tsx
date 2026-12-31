import { cn } from "cn";
import { Bell } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { Link } from "@/i18n/navigation";
import { useMarkAsRead } from "../_hooks/use-notifications";
import { useComboMessage } from "../_hooks/use-combo-message";
import type { NotificationItemProps } from "../_types/notification.types";
import { getMessageKey } from "../_utils/notification-message.utils";

export function NotificationItem({
  notification,
  userId,
  ordersHref,
  onOpen,
}: NotificationItemProps) {
  const t = useTranslations("Notifications");
  const format = useFormatter();
  const getComboMessage = useComboMessage();
  const isAdmin = "orderId" in notification || "comboId" in notification;
  // Only a driver's one has its time
  const isDriver = "createdAt" in notification;
  const { mutate: markAsRead } = useMarkAsRead(
    userId,
    isAdmin ? "admin" : isDriver ? "driver" : "customer",
  );
  const { id, isRead } = notification;

  function getContent() {
    if ("comboId" in notification) {
      return { href: `/admin/menu/${encodeURIComponent(notification.comboId)}`, ...getComboMessage(notification) };
    }
    const { orderNumber } = notification;
    const message = getMessageKey(notification);
    const orderPath = "orderId" in notification ? encodeURIComponent(notification.orderId) : orderNumber;
    return {
      // The order may be with someone else by now, so a driver goes to the list of what they still have
      href: isDriver ? ordersHref : `${ordersHref}/${orderPath}`,
      title: t(`${message}.title`),
      description: t.rich(`${message}.description`, {
        number: String(orderNumber),
        bdi: (chunks) => <bdi className="whitespace-nowrap">{chunks}</bdi>,
      }),
    };
  }
  const { href, title, description } = getContent();
  // Still in the list, but there is nothing to decide about it now
  const isOver = "comboId" in notification && !notification.isCurrent;

  function open() {
    if (!isRead) markAsRead(id);
    onOpen?.();
  }

  return (
    <div role="listitem">
      <Item
        variant="outline"
        size="sm"
        className={cn("flex-nowrap", isRead ? "bg-background" : isDriver ? "border-info bg-info-surface" : "bg-error-surface")}
        render={<Link href={href} onClick={open} />}
      >
        <ItemMedia variant="icon" className={isDriver ? "text-info" : "text-primary"}>
          <Bell aria-hidden="true" className="size-4.5" />
        </ItemMedia>
        <ItemContent className="min-w-0">
          <ItemTitle className="line-clamp-none font-bold">{title}</ItemTitle>
          <ItemDescription className="line-clamp-none wrap-anywhere">{description}</ItemDescription>
          {isDriver && (
            <time dateTime={notification.createdAt} className="text-xs text-muted-foreground">
              {format.dateTime(new Date(notification.createdAt), {
                day: "numeric",
                month: "long",
                hour: "numeric",
                minute: "2-digit",
                numberingSystem: "latn",
              })}
            </time>
          )}
          {"comboId" in notification && (
            <span className={isOver ? "text-xs text-muted-foreground" : "text-xs font-bold text-primary"}>{t(isOver ? "combo.over" : "combo.review")}</span>
          )}
        </ItemContent>
        {!isRead && (
          <Badge variant={isDriver ? "info" : "error"} className="self-start">
            {t("new")}
          </Badge>
        )}
      </Item>
    </div>
  );
}
