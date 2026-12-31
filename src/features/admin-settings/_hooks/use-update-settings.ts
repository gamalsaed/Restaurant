import { mutationOptions, type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query";
import { hideDataOnAccessError } from "@/features/admin-orders/_utils/admin-orders-query.utils";
import { updateAdminSettings } from "../_services/admin-settings-client.service";
import type { UpdateSettingsRequest } from "../_types/admin-settings.types";
import { adminSettingsKeys } from "../_utils/admin-settings-query.utils";
import { adminSettingsOptions } from "./use-admin-settings";

export const updateSettingsOptions = (client: QueryClient, userId: string) => {
  const mutationKey = adminSettingsKeys.update(userId);
  const { queryKey } = adminSettingsOptions(userId);

  return mutationOptions({
    mutationKey,
    mutationFn: (data: UpdateSettingsRequest) =>
      hideDataOnAccessError({ client, queryKey: mutationKey }, userId, updateAdminSettings(data)),
    // Offline should fail right away, instead of saving later by surprise
    networkMode: "always",
    // The first try could have worked, so only a person may try again
    retry: false,
    onSuccess: async (saved) => {
      // An answer that is still on its way has the old settings
      await client.cancelQueries({ queryKey, exact: true });
      client.setQueryData(queryKey, { success: true, data: saved });
    },
    onError: ({ cause }) => {
      // The data was already hidden for 401 and 403. Nothing changed for 400 and 415
      if (cause === 401 || cause === 403 || cause === 400 || cause === 415) return;
      // Someone else saved, or ours may have been saved without an answer
      void client.invalidateQueries({ queryKey, exact: true });
    },
  });
};

export const useUpdateSettings = (userId: string) =>
  useMutation(updateSettingsOptions(useQueryClient(), userId));
