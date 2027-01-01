import {
  mutationOptions,
  type QueryClient,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  hideDataOnAccessError,
  shouldRetry,
} from "@/features/admin-orders/_utils/admin-orders-query.utils";
import { fetchHome, saveHome } from "../_services/home-client.service";
import type { HomeSave } from "../_types/home-form.types";

export const homeOptions = (userId: string) =>
  queryOptions({
    // hideDataOnAccessError needs it to start with "admin" and the userId
    queryKey: ["admin", userId, "home"],
    queryFn: (context) => hideDataOnAccessError(context, userId, fetchHome(context.signal)),
    retry: shouldRetry,
  });

export const useHome = (userId: string) => useQuery(homeOptions(userId));

export const saveHomeOptions = (client: QueryClient, userId: string) => {
  const mutationKey = ["admin", userId, "save-home"];
  const { queryKey } = homeOptions(userId);

  return mutationOptions({
    mutationKey,
    mutationFn: (save: HomeSave) =>
      hideDataOnAccessError({ client, queryKey: mutationKey }, userId, saveHome(save)),
    // Fail right away without internet, instead of waiting and saving later by surprise
    networkMode: "always",
    // The first try could have worked, so only a person may try again
    retry: false,
    onSuccess: async (saved) => {
      // An answer that is still on its way has the old page
      await client.cancelQueries({ queryKey, exact: true });
      client.setQueryData(queryKey, saved);
    },
    onError: ({ cause }) => {
      if (cause === 401 || cause === 403) return;
      // Someone else saved, or ours may have been saved without an answer
      void client.invalidateQueries({ queryKey, exact: true });
    },
  });
};

export const useSaveHome = (userId: string) => useMutation(saveHomeOptions(useQueryClient(), userId));
