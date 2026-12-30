import type { AdminCustomersQuery } from "../_types/admin-customers.types";

// The key and the request both go through this, so the same filters never load twice
const normalizeQuery = ({ page, limit, search, status }: AdminCustomersQuery): AdminCustomersQuery => ({
  page,
  limit,
  search: search?.trim() || undefined,
  status,
});

export function serializeAdminCustomersQuery(query: AdminCustomersQuery) {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(normalizeQuery(query))) {
    if (value !== undefined) params.set(name, String(value));
  }
  return params.toString();
}

export const isSameListExceptPage = (a: AdminCustomersQuery, b: AdminCustomersQuery) =>
  serializeAdminCustomersQuery({ ...a, page: 1 }) === serializeAdminCustomersQuery({ ...b, page: 1 });

export const adminCustomersKeys = {
  // userId is in every key so two accounts on one browser never share data.
  // hideDataOnAccessError needs it to start with "admin" and the userId
  lists: (userId: string) => ["admin", userId, "customers", "list"] as const,
  list: (userId: string, query: AdminCustomersQuery) =>
    [...adminCustomersKeys.lists(userId), normalizeQuery(query)] as const,
  detail: (userId: string, customerId: string) =>
    ["admin", userId, "customers", "detail", customerId] as const,
  // Apart from the detail, so changing the page doesn't load the profile again
  orders: (userId: string, customerId: string, page: number) =>
    ["admin", userId, "customers", "orders", customerId, page] as const,
};
