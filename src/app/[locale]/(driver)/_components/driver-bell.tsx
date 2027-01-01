"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { buttonVariants } from "@/components/ui/button";
import { useNotificationSound } from "@/features/notifications/_hooks/use-notification-sound";
import { useNotifications } from "@/features/notifications/_hooks/use-notifications";
import { Link } from "@/i18n/navigation";
import { driverKeys } from "../_hooks/use-driver-queries";

const pollInterval = 10 * 1000;

// The only thing in the driver pages that keeps asking the server. It stays when the page changes
export function DriverBell({ userId }: { userId: string }) {
  const t = useTranslations("Notifications");
  const queryClient = useQueryClient();
  const { data } = useNotifications("driver", userId, pollInterval);
  const first = data?.pages[0];
  useNotificationSound("driver", userId, first?.notifications);

  // Getting or losing an order always sends one, so a new one means the orders changed
  const latestId = first && (first.notifications[0]?.id ?? "");
  const knownId = useRef<string>(undefined);
  useEffect(() => {
    if (latestId === undefined) return;
    if (knownId.current !== undefined && knownId.current !== latestId) {
      queryClient.invalidateQueries({ queryKey: driverKeys.all(userId) });
    }
    knownId.current = latestId;
  }, [latestId, queryClient, userId]);

  const unreadCount = first?.unreadCount ?? 0;

  return (
    <Link
      href="/driver/notifications"
      className={buttonVariants({
        variant: "outline",
        size: "icon",
        className: "relative border-transparent bg-error-surface text-primary",
      })}
    >
      <Bell aria-hidden="true" className="size-5" />
      <span className="sr-only">{t("title")}</span>
      {unreadCount > 0 && (
        <>
          <span
            aria-hidden="true"
            className="absolute -end-1 -top-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-none font-bold text-primary-foreground"
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
          <span className="sr-only">{t("unread", { count: String(unreadCount) })}</span>
        </>
      )}
    </Link>
  );
}
