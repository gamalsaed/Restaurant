import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import type { NotificationsPage } from "@/shared/_types/notification.types";
import { markAsRead } from "../_actions/notification.actions";

// userId is in the key so two accounts on one browser never share data
const getQueryKey = (userId: string) => ["notifications", userId];

// Server Actions run one at a time, so a read through one could hold up a save
async function fetchNotifications(cursor: string | null, signal: AbortSignal) {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
  const response = await fetch(`/api/notifications${query}`, { signal });
  if (!response.ok) throw new Error("Failed to load notifications", { cause: response.status });
  return (await response.json()) as NotificationsPage;
}

// The navbar and the notifications page share this, so they always show the same thing
export function useNotifications(userId: string) {
  return useInfiniteQuery({
    queryKey: getQueryKey(userId),
    queryFn: ({ pageParam, signal }) => fetchNotifications(pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    refetchOnMount: "always",
    // Trying again won't help a 401 or a 403
    retry: (failures, error) => failures < 1 && !(Number(error.cause) < 500),
  });
}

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
    onSuccess: () => queryClient.invalidateQueries({ queryKey: getQueryKey(userId) }),
    // The order is already open by now, so a toast is what the customer can still see
    onError: () => toast.error(t("markError")),
  });
}
