import {
  infiniteQueryOptions,
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import type { NotificationsPage } from "@/shared/_types/notification.types";
import { markAsRead } from "../_actions/notification.actions";
import type { NotificationAudience } from "../_types/notification.types";

const feedUrls: Record<NotificationAudience, string> = {
  customer: "/api/notifications",
  admin: "/api/admin/notifications",
  driver: "/api/driver/notifications",
};
// An older app doesn't ask for these, so it never gets what it can't show
const feedParams: Record<NotificationAudience, Record<string, string>> = {
  customer: {},
  admin: { include: "combos,outcomes" },
  driver: {},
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
async function fetchNotifications(audience: NotificationAudience, cursor: string | null, signal: AbortSignal) {
  const query = new URLSearchParams({ ...feedParams[audience], ...(cursor && { cursor }) }).toString();
  const response = await fetch(`${feedUrls[audience]}${query && `?${query}`}`, { signal });
  if (!response.ok) throw new Error("Failed to load notifications", { cause: response.status });
  return (await response.json()) as NotificationsPage;
}

// The popover and the notifications page share this, so they always show the same thing.
// Only one of them should poll, each one has its own timer
export function notificationsOptions(
  audience: NotificationAudience,
  userId: string,
  pollInterval?: number,
) {
  return infiniteQueryOptions({
    queryKey: getQueryKey(audience, userId),
    enabled: !!userId,
    queryFn: ({ pageParam, signal }) => fetchNotifications(audience, pageParam, signal),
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

export function useNotifications(
  audience: NotificationAudience,
  userId: string,
  pollInterval?: number,
) {
  const result = useInfiniteQuery(notificationsOptions(audience, userId, pollInterval));
  // A failed background refresh normally keeps the last page visible.
  return isAccessError(result.error) ? { ...result, data: undefined } : result;
}

export function useMarkAdminFeedRead(userId: string) {
  const t = useTranslations("Notifications");
  const client = useQueryClient();
  return useMutation({
    networkMode: "always",
    mutationFn: async (through: string) => {
      const response = await fetch(`${feedUrls.admin}?through=${encodeURIComponent(through)}`, { method: "PATCH" });
      if (!response.ok) throw new Error("Cannot update notifications");
    },
    onSettled: () => client.invalidateQueries({ queryKey: getQueryKey("admin", userId) }),
    onError: () => toast.error(t("markAllError")),
  });
}

export function useMarkAsRead(userId: string, audience: NotificationAudience) {
  const t = useTranslations("Notifications");
  const queryClient = useQueryClient();

  return useMutation({
    // Offline should fail right away, by default it waits
    networkMode: "always",
    mutationFn: async (id: string) => {
      if (audience !== "customer") {
        const response = await fetch(`${feedUrls[audience]}?id=${encodeURIComponent(id)}`, {
          method: "PATCH",
        });
        if (!response.ok) throw new Error("Unable to mark notification", { cause: response.status });
        return;
      }
      const { error } = await markAsRead(id);
      if (error) throw new Error(error);
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: getQueryKey(audience, userId) }),
    // The order is already open by now.
    onError: () => toast.error(t("markError")),
  });
}
