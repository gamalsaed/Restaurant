import { queryOptions, skipToken, useQuery } from "@tanstack/react-query";
import { fetchAdminOrders, fetchBoardOrders } from "../_services/admin-orders-client.service";
import type { AdminOrdersQuery } from "../_types/admin-orders.types";
import {
  adminOrdersKeys,
  hideDataOnAccessError,
  isSameListExceptPage,
  shouldRetry,
} from "../_utils/admin-orders-query.utils";

type UseAdminOrdersOptions = {
  // From the session the server checked. Nothing loads without it
  userId: string | undefined;
  filters: AdminOrdersQuery;
};

// Orders change all the time, so the table and the board refresh the same way
const liveOrders = (userId: string) => ({
  // They get old faster than the default
  staleTime: 10 * 1000,
  gcTime: 5 * 60 * 1000,
  refetchInterval: ({ state }: { state: { error: Error | null } }) => {
    const status = state.error?.cause;
    return userId && status !== 401 && status !== 403 ? 10_000 : false;
  },
  refetchIntervalInBackground: false,
  refetchOnWindowFocus: "always" as const,
  retry: shouldRetry,
});

export const adminOrdersOptions = ({ userId = "", filters }: UseAdminOrdersOptions) =>
  queryOptions({
    queryKey: adminOrdersKeys.list(userId, filters),
    queryFn: userId
      ? (context) =>
          hideDataOnAccessError(context, userId, fetchAdminOrders(filters, context.signal))
      : skipToken,
    // Keep the old page only while moving to another page of the same list.
    // This has to stay an inline function: TanStack Query reuses the old result, without
    // asking again, when it gets the same function twice
    placeholderData: (previousData, previousQuery) => {
      if (!previousQuery) return undefined;
      const [, previousUserId, , , previousFilters] = previousQuery.queryKey;
      const isSameList =
        previousUserId === userId && isSameListExceptPage(previousFilters, filters);
      return isSameList ? previousData : undefined;
    },
    ...liveOrders(userId),
  });

export function useAdminOrders(options: UseAdminOrdersOptions) {
  return useQuery(adminOrdersOptions(options));
}

// userId comes from the session the server checked
export const boardOrdersOptions = (userId: string) =>
  queryOptions({
    queryKey: adminOrdersKeys.board(userId),
    queryFn: (context) =>
      hideDataOnAccessError(context, userId, fetchBoardOrders(context.signal)),
    ...liveOrders(userId),
  });

export function useBoardOrders(userId: string) {
  return useQuery(boardOrdersOptions(userId));
}
