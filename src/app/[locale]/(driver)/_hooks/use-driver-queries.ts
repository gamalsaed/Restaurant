import { queryOptions, useQuery, type UseQueryResult } from "@tanstack/react-query";
import { shouldRetry } from "@/features/admin-orders/_utils/admin-orders-query.utils";
import type { DriverHistoryQuery } from "@/shared/_types/driver-orders.types";
import { fetchAccount, fetchHistory, fetchOrder, fetchOrders } from "../_services/driver-client.service";

// userId is in every key so two accounts on one browser never share data
export const driverKeys = {
  all: (userId: string) => ["driver", userId] as const,
  account: (userId: string) => [...driverKeys.all(userId), "account"] as const,
  orders: (userId: string) => [...driverKeys.all(userId), "orders"] as const,
  order: (userId: string, attemptId: string) =>
    [...driverKeys.all(userId), "order", attemptId] as const,
  history: (userId: string, query: DriverHistoryQuery) =>
    [...driverKeys.all(userId), "history", query] as const,
};

// The bell makes all of these load again when a notification arrives
const common = { staleTime: 10 * 1000, retry: shouldRetry };

// Asking again won't help after the session ended or the account was blocked
const isRefused = (error: Error | null) => error?.cause === 401 || error?.cause === 403;

// A failed refresh keeps the old data. After a 401, 403 or 404 it isn't theirs to see anymore
const hideRefused = <T,>(result: UseQueryResult<T>) => ({
  ...result,
  data: Number(result.error?.cause) < 500 ? undefined : result.data,
});

export const useDriverAccount = (userId: string) =>
  hideRefused(
    useQuery(
      queryOptions({
        ...common,
        queryKey: driverKeys.account(userId),
        queryFn: ({ signal }) => fetchAccount(signal),
      }),
    ),
  );

// The dashboard is live and also asks by itself: nobody is notified when an order joins or leaves
// a trip that hasn't left. Only while the page is visible, and one request at a time
export const useDriverOrders = (userId: string, { live = false } = {}) =>
  hideRefused(
    useQuery(
      queryOptions({
        ...common,
        queryKey: driverKeys.orders(userId),
        queryFn: ({ signal }) => fetchOrders(signal),
        refetchInterval: ({ state }) => live && !isRefused(state.error) && 10 * 1000,
        refetchIntervalInBackground: false,
        refetchOnWindowFocus: ({ state }) => !isRefused(state.error) && (live ? "always" : true),
        refetchOnReconnect: ({ state }) => !isRefused(state.error) && (live ? "always" : true),
      }),
    ),
  );

export const useDriverOrder = (userId: string, attemptId: string) =>
  hideRefused(
    useQuery(
      queryOptions({
        ...common,
        queryKey: driverKeys.order(userId, attemptId),
        queryFn: ({ signal }) => fetchOrder(attemptId, signal),
      }),
    ),
  );

export const useDriverHistory = (userId: string, query: DriverHistoryQuery) =>
  hideRefused(
    useQuery(
      queryOptions({
        ...common,
        queryKey: driverKeys.history(userId, query),
        queryFn: ({ signal }) => fetchHistory(query, signal),
      }),
    ),
  );
