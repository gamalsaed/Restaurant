import type { Query, QueryClient, QueryKey } from "@tanstack/react-query";
import type { DriverOptionsQuery } from "../_types/admin-order-drivers.types";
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
  buyer: getChoice(filters.buyer),
  driverId: getChoice(filters.driverId),
  date: getChoice(filters.date),
  endDate: getChoice(filters.endDate),
  createdWithin: filters.createdWithin,
  sort: filters.sort,
  sortBy: filters.sortBy,
});

const normalizeDriverQuery = ({ page, limit, search }: DriverOptionsQuery): DriverOptionsQuery => ({
  page,
  limit,
  search: search?.trim() || undefined,
});

function toQueryString(values: AdminOrdersQuery | DriverOptionsQuery) {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(values)) {
    if (value !== undefined) params.set(name, String(value));
  }
  return params.toString();
}

export const serializeAdminOrdersQuery = (filters: AdminOrdersQuery) =>
  toQueryString(normalizeFilters(filters));

export const serializeDriverOptionsQuery = (query: DriverOptionsQuery) =>
  toQueryString(normalizeDriverQuery(query));

export const isSameListExceptPage = (a: AdminOrdersQuery, b: AdminOrdersQuery) =>
  serializeAdminOrdersQuery({ ...a, page: 1 }) === serializeAdminOrdersQuery({ ...b, page: 1 });

// userId is in every key so two accounts on one browser never share data
export const adminOrdersKeys = {
  orders: (userId: string) => ["admin", userId, "orders"] as const,
  lists: (userId: string) => [...adminOrdersKeys.orders(userId), "list"] as const,
  list: (userId: string, filters: AdminOrdersQuery) =>
    [...adminOrdersKeys.lists(userId), normalizeFilters(filters)] as const,
  // Under "lists", so an order action makes the board get old too
  board: (userId: string) => [...adminOrdersKeys.lists(userId), "board"] as const,
  details: (userId: string) => [...adminOrdersKeys.orders(userId), "detail"] as const,
  detail: (userId: string, orderId: string) =>
    [...adminOrdersKeys.details(userId), orderId] as const,
  action: (userId: string, orderId: string) =>
    [...adminOrdersKeys.orders(userId), "action", orderId] as const,
  // Under "orders", so all orders' driver lists can get old together
  allDriverOptions: (userId: string) =>
    [...adminOrdersKeys.orders(userId), "driver-options"] as const,
  driverOptions: (userId: string, orderId: string, query: DriverOptionsQuery) =>
    [...adminOrdersKeys.allDriverOptions(userId), orderId, normalizeDriverQuery(query)] as const,
  // One delivery trip's preview, and sending it out
  trips: (userId: string) => [...adminOrdersKeys.orders(userId), "trip"] as const,
  trip: (userId: string, tripId: string) => [...adminOrdersKeys.trips(userId), tripId] as const,
  dispatches: (userId: string) => [...adminOrdersKeys.orders(userId), "dispatch"] as const,
  dispatch: (userId: string, tripId: string) =>
    [...adminOrdersKeys.dispatches(userId), tripId] as const,
  withdrawals: (userId: string) => [...adminOrdersKeys.orders(userId), "withdraw"] as const,
  withdraw: (userId: string, orderId: string) =>
    [...adminOrdersKeys.withdrawals(userId), orderId] as const,
  // Every driver, for the orders filter only
  deliveryOptions: (userId: string) => ["admin", userId, "delivery-options"] as const,
};

// The client service puts the HTTP status in cause. No status means the network failed
export const shouldRetry = (failures: number, error: Error) =>
  failures < 2 && error.name !== "AbortError" && !(Number(error.cause) < 500);

export function replaceDataWithError(query: Query, error: Error) {
  query.setState({
    data: undefined,
    dataUpdatedAt: 0,
    error,
    errorUpdatedAt: Date.now(),
    status: "error",
    fetchStatus: "idle",
  });
}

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
        replaceDataWithError(query, error);
      }
    }
    throw error;
  }
}
