"use client";

import { History } from "lucide-react";
import { useTranslations } from "next-intl";
import { useQueryStates } from "nuqs";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorBox } from "@/shared/components/error-box";
import { useActivity } from "../_hooks/use-activity";
import { activityUrlParsers, toActivityFilters } from "../_utils/activity.utils";
import { ActivityEvent } from "./activity-event";
import { ActivityFilters } from "./activity-filters";

type ActivityLogProps = { userId: string; timeZone: string; currency: string };

export function ActivityLog({ userId, timeZone, currency }: ActivityLogProps) {
  const t = useTranslations("Admin.Activity");
  // Back should undo a filter, so they are pushed
  const [url, setUrl] = useQueryStates(activityUrlParsers, { history: "push" });
  const filters = toActivityFilters(url);
  const activity = useActivity(userId, filters);
  const items = activity.data?.pages.flatMap((page) => page.items) ?? [];
  const hasFilters = Object.values(filters).some(Boolean);

  return (
    <div className="flex flex-col gap-4">
      <ActivityFilters
        userId={userId}
        timeZone={timeZone}
        filters={filters}
        hasFilters={hasFilters}
        onChange={(changes) => void setUrl(changes)}
        onClear={() => void setUrl(null)}
      />
      <p className="text-xs text-muted-foreground">{t("historyNote")}</p>
      {activity.isPending && <Skeleton className="h-80 rounded-xl" />}
      {activity.isSuccess && items.length === 0 && (
        <Empty className="rounded-xl border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <History aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>{t("emptyTitle")}</EmptyTitle>
            <EmptyDescription>{t(hasFilters ? "noMatches" : "empty")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      {items.length > 0 && (
        <ol aria-label={t("title")} className="divide-y rounded-xl border bg-card">
          {items.map((item) => (
            <ActivityEvent key={item.id} item={item} timeZone={timeZone} currency={currency} />
          ))}
        </ol>
      )}
      {activity.isError ? (
        // What already loaded stays above it
        <>
          <ErrorBox error={t("loadError")} />
          <Button
            variant="outline"
            className="self-center"
            loading={activity.isFetching}
            disabled={activity.isFetching}
            onClick={() => (activity.isFetchNextPageError ? activity.fetchNextPage() : activity.refetch())}
          >
            {t("retry")}
          </Button>
        </>
      ) : (
        activity.hasNextPage && (
          <Button
            variant="outline"
            className="self-center"
            loading={activity.isFetchingNextPage}
            disabled={activity.isFetchingNextPage}
            onClick={() => activity.fetchNextPage()}
          >
            {t("showOlder")}
          </Button>
        )
      )}
    </div>
  );
}
