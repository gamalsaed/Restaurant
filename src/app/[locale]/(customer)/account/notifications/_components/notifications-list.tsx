"use client";

import { Bell } from "lucide-react";
import { useTranslations } from "next-intl";
import { NotificationItem } from "@/app/[locale]/(customer)/_components/notification-item";
import { NotificationsError } from "@/app/[locale]/(customer)/_components/notifications-error";
import { useNotifications } from "@/app/[locale]/(customer)/_hooks/use-notifications";
import type { NotificationsProps } from "@/app/[locale]/(customer)/_types/notification.types";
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

export function NotificationsList({ userId }: NotificationsProps) {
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
  } = useNotifications(userId);

  // Same size as the shell's placeholder, so the page doesn't jump
  if (isPending) return <Skeleton className="h-48 w-full" />;

  const notifications = data?.pages.flatMap((page) => page.notifications) ?? [];

  return (
    <>
      {!error && notifications.length === 0 && (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Bell aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>{t("emptyTitle")}</EmptyTitle>
            <EmptyDescription>{t("emptyDescription")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      {notifications.length > 0 && (
        <ItemGroup className="gap-3.5">
          {notifications.map((notification) => (
            <NotificationItem key={notification.id} notification={notification} userId={userId} />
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
