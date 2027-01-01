import { infiniteQueryOptions, useInfiniteQuery } from "@tanstack/react-query";
import { hideDataOnAccessError, shouldRetry } from "@/features/admin-orders/_utils/admin-orders-query.utils";
import type { ActivityFilters, ActivityPage, ActivityResponse } from "@/shared/_types/admin-activity.types";

async function fetchActivity(filters: ActivityFilters, cursor: string | null, signal: AbortSignal): Promise<ActivityPage> {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries({ ...filters, cursor })) {
    if (value) query.set(name, value);
  }
  const response = await fetch(`/api/admin/activity?${query}`, { signal });
  if (!response.ok) throw new Error("Failed to load the activity", { cause: response.status });
  return ((await response.json()) as ActivityResponse).data;
}

export const activityOptions = (userId: string, filters: ActivityFilters) =>
  infiniteQueryOptions({
    // hideDataOnAccessError needs it to start with "admin" and the userId
    queryKey: ["admin", userId, "activity", filters],
    queryFn: (context) =>
      hideDataOnAccessError(context, userId, fetchActivity(filters, context.pageParam, context.signal)),
    initialPageParam: null as string | null,
    getNextPageParam: ({ nextCursor }) => nextCursor,
    // Someone who just changed a price and comes here should find it
    refetchOnMount: "always",
    retry: shouldRetry,
  });

export const useActivity = (userId: string, filters: ActivityFilters) =>
  useInfiniteQuery(activityOptions(userId, filters));
