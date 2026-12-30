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
  lists: (userId: string) => ["admin", userId, "drivers", "list"] as const,
  list: (userId: string, query: AdminDriversQuery) =>
    [...adminDriversKeys.lists(userId), normalizeQuery(query)] as const,
  detail: (userId: string, driverId: string) =>
    ["admin", userId, "drivers", "detail", driverId] as const,
  // Apart from the detail, so changing the page doesn't load the profile again
  allHistory: (userId: string, driverId: string) =>
    ["admin", userId, "drivers", "history", driverId] as const,
  history: (userId: string, driverId: string, page: number) =>
    [...adminDriversKeys.allHistory(userId, driverId), page] as const,
};
