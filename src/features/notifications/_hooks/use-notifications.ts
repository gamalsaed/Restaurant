import { skipToken, useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import type { NotificationsPage } from "@/shared/_types/notification.types";
import { markAsRead } from "../_actions/notification.actions";
import type { NotificationAudience } from "../_types/notification.types";

// The API only has customer notifications, so there is nothing to load for admins yet
const feedUrls: Record<NotificationAudience, string | null> = {
  customer: "/api/notifications",
  admin: null,
};

// userId is in the key so two accounts on one browser never share data.
// The audience is there because one account can be a customer and an admin
const getQueryKey = (audience: NotificationAudience, userId: string) => [
  "notifications",
  audience,
  userId,
];

const isAccessError = (error: Error | null) => error?.cause === 401 || error?.cause === 403;

// Server Actions run one at a time, so a read through one could hold up a save
async function fetchNotifications(url: string, cursor: string | null, signal: AbortSignal) {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
  const response = await fetch(`${url}${query}`, { signal });
  if (!response.ok) throw new Error("Failed to load notifications", { cause: response.status });
  return (await response.json()) as NotificationsPage;
}

// The popover and the notifications page share this, so they always show the same thing.
// Only one of them should poll, each one has its own timer
export function useNotifications(
  audience: NotificationAudience,
  userId: string,
  pollInterval?: number,
) {
  const url = feedUrls[audience];

  return useInfiniteQuery({
    queryKey: getQueryKey(audience, userId),
    queryFn:
      url === null
        ? skipToken
        : ({ pageParam, signal }) => fetchNotifications(url, pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    refetchOnMount: "always",
    // Asking again won't help after the session ended or the account was blocked
    refetchInterval: ({ state }) =>
      pollInterval && !isAccessError(state.error) ? pollInterval : false,
    // The sound matters most when the user is in another tab
    refetchIntervalInBackground: true,
    // Trying again won't help a 401 or a 403
    retry: (failures, error) => failures < 1 && !(Number(error.cause) < 500),
  });
}

// Customers only, like the action it calls
export function useMarkAsRead(userId: string) {
  const t = useTranslations("Notifications");
  const queryClient = useQueryClient();

  return useMutation({
    // Offline should fail right away, by default it waits
    networkMode: "always",
    mutationFn: async (id: string) => {
      const { error } = await markAsRead(id);
      if (error) throw new Error(error);
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: getQueryKey("customer", userId) }),
    // The order is already open by now, so a toast is what the customer can still see
    onError: () => toast.error(t("markError")),
  });
}
