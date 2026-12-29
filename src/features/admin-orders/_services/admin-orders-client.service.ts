import type {
  AdminOrdersQuery,
  AdminOrdersResponse,
  DeliveryOptionsResponse,
} from "../_types/admin-orders.types";
import { serializeAdminOrdersQuery } from "../_utils/admin-orders-query.utils";

// Runs in the browser. The other services in this folder are server only

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  // The status is enough to pick a message, the server's own text stays out of the page
  if (!response.ok) throw new Error("Request failed", { cause: response.status });
  return response.json();
}

export const fetchAdminOrders = (filters: AdminOrdersQuery, signal?: AbortSignal) =>
  getJson<AdminOrdersResponse>(`/api/admin/orders?${serializeAdminOrdersQuery(filters)}`, signal);

export const fetchDeliveryOptions = (signal?: AbortSignal) =>
  getJson<DeliveryOptionsResponse>("/api/admin/delivery-options", signal);
