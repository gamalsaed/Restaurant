import type { QueryClient, QueryKey } from "@tanstack/react-query";
import type { AdminOrdersQuery } from "../_types/admin-orders.types";

// "all" only means something to the dropdowns, for the API it is no filter
const getChoice = <T extends string>(value: T | undefined) =>
  value && value !== "all" ? value : undefined;

// The key and the request both go through this, so the same filters never load twice.
// Only the listed fields get through
const normalizeFilters = (filters: AdminOrdersQuery): AdminOrdersQuery => ({
  page: filters.page,
  limit: filters.limit,
  search: filters.search?.trim() || undefined,
  status: getChoice(filters.status),
  driverId: getChoice(filters.driverId),
  date: getChoice(filters.date),
  sort: filters.sort,
  sortBy: filters.sortBy,
});

export function serializeAdminOrdersQuery(filters: AdminOrdersQuery) {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(normalizeFilters(filters))) {
    if (value !== undefined) params.set(name, String(value));
  }
  return params.toString();
}

export const isSameListExceptPage = (a: AdminOrdersQuery, b: AdminOrdersQuery) =>
  serializeAdminOrdersQuery({ ...a, page: 1 }) === serializeAdminOrdersQuery({ ...b, page: 1 });

// userId is in every key so two accounts on one browser never share data
export const adminOrdersKeys = {
  orders: (userId: string) => ["admin", userId, "orders"] as const,
  list: (userId: string, filters: AdminOrdersQuery) =>
    [...adminOrdersKeys.orders(userId), "list", normalizeFilters(filters)] as const,
  deliveryOptions: (userId: string) => ["admin", userId, "delivery-options"] as const,
};

// The client service puts the HTTP status in cause. No status means the network failed
export const shouldRetry = (failures: number, error: Error) =>
  failures < 2 && error.name !== "AbortError" && !(Number(error.cause) < 500);

// TanStack Query keeps the old data when a refresh fails. After a 401 or a 403 this account
// may not see it anymore, so remove everything it loaded, other pages included
export async function hideDataOnAccessError<T>(
  { client, queryKey }: { client: QueryClient; queryKey: QueryKey },
  userId: string,
  request: Promise<T>,
) {
  try {
    return await request;
  } catch (error) {
    if (error instanceof Error && (error.cause === 401 || error.cause === 403)) {
      for (const query of client.getQueryCache().findAll({ queryKey: ["admin", userId] })) {
        // A canceled request could bring its old data back, so stop it before the cleanup.
        // The one that failed is ending by itself
        if (query.queryKey !== queryKey) query.cancel({ silent: true });
        query.setState({
          data: undefined,
          dataUpdatedAt: 0,
          error,
          errorUpdatedAt: Date.now(),
          status: "error",
          fetchStatus: "idle",
        });
      }
    }
    throw error;
  }
}
