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

// Nothing polls here. The bell does, and it makes all of these load again when something arrives
const common = { staleTime: 10 * 1000, retry: shouldRetry };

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

export const useDriverOrders = (userId: string) =>
  hideRefused(
    useQuery(
      queryOptions({
        ...common,
        queryKey: driverKeys.orders(userId),
        queryFn: ({ signal }) => fetchOrders(signal),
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
