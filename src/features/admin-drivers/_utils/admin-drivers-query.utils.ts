import type { QueryClient } from "@tanstack/react-query";
import { adminOrdersKeys } from "@/features/admin-orders/_utils/admin-orders-query.utils";
import type { AdminDriversQuery } from "../_types/admin-drivers.types";

// The key and the request both go through this, so the same filters never load twice
const normalizeQuery = ({ page, limit, search, status }: AdminDriversQuery): AdminDriversQuery => ({
  page,
  limit,
  search: search?.trim() || undefined,
  status,
});

export function serializeAdminDriversQuery(query: AdminDriversQuery) {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(normalizeQuery(query))) {
    if (value !== undefined) params.set(name, String(value));
  }
  return params.toString();
}

export const isSameListExceptPage = (a: AdminDriversQuery, b: AdminDriversQuery) =>
  serializeAdminDriversQuery({ ...a, page: 1 }) === serializeAdminDriversQuery({ ...b, page: 1 });

export const adminDriversKeys = {
  // userId is in every key so two accounts on one browser never share data.
  // hideDataOnAccessError needs it to start with "admin" and the userId
  all: (userId: string) => ["admin", userId, "drivers"] as const,
  lists: (userId: string) => [...adminDriversKeys.all(userId), "list"] as const,
  list: (userId: string, query: AdminDriversQuery) =>
    [...adminDriversKeys.lists(userId), normalizeQuery(query)] as const,
  detail: (userId: string, driverId: string) =>
    [...adminDriversKeys.all(userId), "detail", driverId] as const,
  // Apart from the detail, so changing the page doesn't load the profile again
  histories: (userId: string) => [...adminDriversKeys.all(userId), "history"] as const,
  allHistory: (userId: string, driverId: string) =>
    [...adminDriversKeys.histories(userId), driverId] as const,
  history: (userId: string, driverId: string, page: number) =>
    [...adminDriversKeys.allHistory(userId, driverId), page] as const,
};

// Everywhere a driver's name, phone, account or availability can show: their page, the drivers lists
// and statistics, every order's page, list, board and driver choices, and the orders filter.
// The history rows have none of these
export function refreshDriver(client: QueryClient, userId: string, driverId: string) {
  void client.invalidateQueries({ queryKey: adminDriversKeys.detail(userId, driverId), exact: true });
  void client.invalidateQueries({ queryKey: adminDriversKeys.lists(userId) });
  void client.invalidateQueries({ queryKey: adminOrdersKeys.orders(userId) });
  void client.invalidateQueries({ queryKey: adminOrdersKeys.deliveryOptions(userId) });
}
