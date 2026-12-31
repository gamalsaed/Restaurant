import { queryOptions, useQuery } from "@tanstack/react-query";
import {
  hideDataOnAccessError,
  shouldRetry,
} from "@/features/admin-orders/_utils/admin-orders-query.utils";
import { fetchAdminSettings } from "../_services/admin-settings-client.service";
import { adminSettingsKeys } from "../_utils/admin-settings-query.utils";

// userId comes from the session the server checked
export const adminSettingsOptions = (userId: string) =>
  queryOptions({
    queryKey: adminSettingsKeys.detail(userId),
    queryFn: (context) =>
      hideDataOnAccessError(context, userId, fetchAdminSettings(context.signal)),
    retry: shouldRetry,
  });

export const useAdminSettings = (userId: string) => useQuery(adminSettingsOptions(userId));
