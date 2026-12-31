import { queryOptions, useQuery } from "@tanstack/react-query";
import {
  hideDataOnAccessError,
  shouldRetry,
} from "@/features/admin-orders/_utils/admin-orders-query.utils";
import { fetchAdminDrivers } from "../_services/admin-drivers-client.service";
import type { AdminDriversQuery, AdminDriversResponse } from "../_types/admin-drivers.types";
import { adminDriversKeys, isSameListExceptPage } from "../_utils/admin-drivers-query.utils";

type DriversResult = AdminDriversResponse & {
  // Set while another search or filter loads. Only the statistics still hold then, not the rows
  isOtherList?: boolean;
};

// userId comes from the session the server checked
export const adminDriversOptions = (userId: string, query: AdminDriversQuery) =>
  queryOptions({
    queryKey: adminDriversKeys.list(userId, query),
    queryFn: (context): Promise<DriversResult> =>
      hideDataOnAccessError(context, userId, fetchAdminDrivers(query, context.signal)),
    // The statistics are the same for every list, so keep the last answer of this admin.
    // This has to stay an inline function, or TanStack Query reuses the old result without asking again
    placeholderData: (previousData, previousQuery) => {
      if (!previousData || !previousQuery) return undefined;
      const [, previousUserId, , , previous] = previousQuery.queryKey;
      if (previousUserId !== userId) return undefined;
      return { ...previousData, isOtherList: !isSameListExceptPage(previous, query) };
    },
    retry: shouldRetry,
  });

export const useAdminDrivers = (userId: string, query: AdminDriversQuery) =>
  useQuery(adminDriversOptions(userId, query));
