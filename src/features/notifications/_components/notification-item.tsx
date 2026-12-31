import { cn } from "cn";
import { Bell } from "lucide-react";
import { useTranslations } from "next-intl";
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

export function NotificationItem({
  notification,
  userId,
  ordersHref,
  onOpen,
}: NotificationItemProps) {
  const t = useTranslations("Notifications");
  const getComboMessage = useComboMessage();
  const isAdmin = "orderId" in notification || "comboId" in notification;
  const { mutate: markAsRead } = useMarkAsRead(userId, isAdmin ? "admin" : "customer");
  const { id, isRead } = notification;

  function getContent() {
    if ("comboId" in notification) {
      return { href: `/admin/menu/${encodeURIComponent(notification.comboId)}`, ...getComboMessage(notification) };
    }
    const { orderNumber } = notification;
    const isOrder = "orderId" in notification;
    const message = isOrder ? "adminNewOrder" : (`types.${notification.type}` as const);
    return {
      href: `${ordersHref}/${isOrder ? encodeURIComponent(notification.orderId) : orderNumber}`,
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
        className={cn("flex-nowrap", isRead ? "bg-background" : "bg-error-surface")}
        render={<Link href={href} onClick={open} />}
      >
        <ItemMedia variant="icon" className="text-primary">
          <Bell aria-hidden="true" className="size-4.5" />
        </ItemMedia>
        <ItemContent className="min-w-0">
          <ItemTitle className="line-clamp-none font-bold">{title}</ItemTitle>
          <ItemDescription className="line-clamp-none wrap-anywhere">{description}</ItemDescription>
          {"comboId" in notification && (
            <span className={isOver ? "text-xs text-muted-foreground" : "text-xs font-bold text-primary"}>{t(isOver ? "combo.over" : "combo.review")}</span>
          )}
        </ItemContent>
        {!isRead && (
          <Badge variant="error" className="self-start">
            {t("new")}
          </Badge>
        )}
      </Item>
    </div>
  );
}
