import { queryOptions, useQuery } from "@tanstack/react-query";
import {
  hideDataOnAccessError,
  shouldRetry,
} from "@/features/admin-orders/_utils/admin-orders-query.utils";
import {
  fetchAdminDriver,
  fetchAdminDriverHistory,
} from "../_services/admin-drivers-client.service";
import { adminDriversKeys } from "../_utils/admin-drivers-query.utils";

// userId comes from the session the server checked, driverId from the URL
export const adminDriverOptions = (userId: string, driverId: string) =>
  queryOptions({
    queryKey: adminDriversKeys.detail(userId, driverId),
    queryFn: (context) =>
      hideDataOnAccessError(context, userId, fetchAdminDriver(driverId, context.signal)),
    retry: shouldRetry,
  });

export const adminDriverHistoryOptions = (userId: string, driverId: string, page: number) =>
  queryOptions({
    queryKey: adminDriversKeys.history(userId, driverId, page),
    queryFn: (context) =>
      hideDataOnAccessError(
        context,
        userId,
        fetchAdminDriverHistory(driverId, page, context.signal),
      ),
    // Keep the old page only while moving to another page of the same driver.
    // This has to stay an inline function, or TanStack Query reuses the old result without asking again
    placeholderData: (previousData, previousQuery) => {
      if (!previousQuery) return undefined;
      const [, previousUserId, , , previousDriverId] = previousQuery.queryKey;
      return previousUserId === userId && previousDriverId === driverId ? previousData : undefined;
    },
    retry: shouldRetry,
  });

export const useAdminDriver = (userId: string, driverId: string) =>
  useQuery(adminDriverOptions(userId, driverId));

export const useAdminDriverHistory = (userId: string, driverId: string, page: number) =>
  useQuery(adminDriverHistoryOptions(userId, driverId, page));
