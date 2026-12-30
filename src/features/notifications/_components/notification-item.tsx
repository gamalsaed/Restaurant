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
import type { NotificationItemProps } from "../_types/notification.types";

export function NotificationItem({
  notification,
  userId,
  ordersHref,
  onOpen,
}: NotificationItemProps) {
  const t = useTranslations("Notifications");
  const isAdmin = "orderId" in notification;
  const { mutate: markAsRead } = useMarkAsRead(userId, isAdmin ? "admin" : "customer");
  const { id, type, orderNumber, isRead } = notification;

  const target = isAdmin ? encodeURIComponent(notification.orderId) : orderNumber;
  const message = isAdmin ? "adminNewOrder" : (`types.${type}` as const);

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
        render={<Link href={`${ordersHref}/${target}`} onClick={open} />}
      >
        <ItemMedia variant="icon" className="text-primary">
          <Bell aria-hidden="true" className="size-4.5" />
        </ItemMedia>
        <ItemContent className="min-w-0">
          <ItemTitle className="line-clamp-none font-bold">{t(`${message}.title`)}</ItemTitle>
          <ItemDescription className="line-clamp-none wrap-anywhere">
            {t.rich(`${message}.description`, {
              number: String(orderNumber),
              bdi: (chunks) => <bdi className="whitespace-nowrap">{chunks}</bdi>,
            })}
          </ItemDescription>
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
