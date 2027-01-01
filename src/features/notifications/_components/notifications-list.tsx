"use client";

import { Bell } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { ItemGroup } from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import { NotificationItem } from "@/features/notifications/_components/notification-item";
import { NotificationsError } from "@/features/notifications/_components/notifications-error";
import { useMarkAdminFeedRead, useNotifications } from "@/features/notifications/_hooks/use-notifications";
import type { NotificationAudience, NotificationsProps } from "@/features/notifications/_types/notification.types";

function MarkAll({ userId, through }: { userId: string; through: string }) {
  const t = useTranslations("Notifications");
  const action = useMarkAdminFeedRead(userId);
  return (
    <Button variant="outline" disabled={action.isPending} onClick={() => action.mutate(through)}>
      {t("markAll")}
    </Button>
  );
}

const emptyTexts = {
  customer: "emptyDescription",
  admin: "adminEmpty",
  driver: "driverEmpty",
} as const;

const ordersHrefs = { customer: "/account/orders", admin: "/admin/orders", driver: "/driver" };

export function NotificationsList({ userId, audience = "customer" }: NotificationsProps & {
  audience?: NotificationAudience;
}) {
  const t = useTranslations("Notifications");
  const {
    data,
    error,
    isPending,
    isFetchNextPageError,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch,
  } = useNotifications(audience, userId);

  // Same size as the shell's placeholder, so the page doesn't jump
  if (isPending) return <Skeleton className="h-48 w-full" />;

  const notifications = data?.pages.flatMap((page) => page.notifications) ?? [];

  return (
    <>
      {!error && audience === "admin" && notifications[0] && !!data?.pages[0]?.unreadCount && (
        <MarkAll userId={userId} through={notifications[0].id} />
      )}
      {!error && notifications.length === 0 && (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Bell aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>{t("emptyTitle")}</EmptyTitle>
            <EmptyDescription>{t(emptyTexts[audience])}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      {notifications.length > 0 && (
        <ItemGroup className="gap-3.5">
          {notifications.map((notification) => (
            <NotificationItem
              key={notification.id}
              notification={notification}
              userId={userId}
              ordersHref={ordersHrefs[audience]}
            />
          ))}
        </ItemGroup>
      )}
      {error ? (
        // What already loaded stays above it
        <NotificationsError
          error={error}
          onRetry={() => (isFetchNextPageError ? fetchNextPage() : refetch())}
        />
      ) : (
        hasNextPage && (
          <Button
            type="button"
            variant="outline"
            loading={isFetchingNextPage}
            disabled={isFetchingNextPage}
            onClick={() => fetchNextPage()}
          >
            {t("showMore")}
          </Button>
        )
      )}
    </>
  );
}
