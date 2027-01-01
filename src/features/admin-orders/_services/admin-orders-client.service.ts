import { adminOrderParamsSchema } from "../_schemas/admin-order-details.schema";
import type {
  AdminOrderActionErrorResponse,
  AdminOrderActionResponse,
  AdminOrderActionResult,
  CloseFailureResponse,
  OrderActionRequest,
} from "../_types/admin-order-actions.types";
import type {
  AdminDeliveryTripResponse,
  DispatchedTrip,
  DispatchTripResponse,
  WithdrawAssignmentResponse,
  WithdrawnAssignment,
} from "../_types/admin-delivery-trips.types";
import type {
  AssignDriverErrorResponse,
  AssignDriverResponse,
  DriverOptionsQuery,
  DriverOptionsResponse,
} from "../_types/admin-order-drivers.types";
import type { AdminOrderDetailsResponse } from "../_types/admin-order-details.types";
import type {
  AdminOrderListItem,
  AdminOrdersQuery,
  AdminOrdersResponse,
  DeliveryOptionsResponse,
} from "../_types/admin-orders.types";
import { OrderActionError } from "../_utils/admin-order-actions.utils";
import { serializeAdminOrdersQuery, serializeDriverOptionsQuery } from "../_utils/admin-orders-query.utils";
import {
  DispatchError,
  type DispatchConflictCode,
  WithdrawalError,
  type WithdrawalConflictCode,
} from "../_utils/delivery-trip.utils";

// Runs in the browser. The other services in this folder are server only

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  // The status is enough to pick a message, the server's own text stays out of the page
  if (!response.ok) throw new Error("Request failed", { cause: response.status });
  return response.json();
}

export const fetchAdminOrders = (filters: AdminOrdersQuery, signal?: AbortSignal) =>
  getJson<AdminOrdersResponse>(`/api/admin/orders?${serializeAdminOrdersQuery(filters)}`, signal);

// The API gives 100 at most, so the board reads every page. Newest first matters here:
// an order that arrives in between only repeats one, it can't push one past the next page
export async function fetchBoardOrders(signal?: AbortSignal) {
  const orders = new Map<string, AdminOrderListItem>();
  let page = 1;
  let hasNextPage = true;

  while (hasNextPage) {
    const { data, pagination } = await fetchAdminOrders(
      { page, limit: 100, sort: "desc", sortBy: "createdAt", createdWithin: "24h" },
      signal,
    );
    for (const order of data) orders.set(order.id, order);
    hasNextPage = pagination.hasNextPage;
    page += 1;
  }

  return [...orders.values()];
}

export async function fetchAdminOrderDetails(orderId: string, signal?: AbortSignal) {
  // A broken link. It fails the way the API would answer, without asking it
  if (!adminOrderParamsSchema.safeParse({ orderId }).success) {
    throw new Error("Invalid order id", { cause: 400 });
  }
  return getJson<AdminOrderDetailsResponse>(
    `/api/admin/orders/${encodeURIComponent(orderId)}`,
    signal,
  );
}

export async function sendOrderAction(
  orderId: string,
  { action, ...body }: OrderActionRequest,
): Promise<AdminOrderActionResult> {
  const response = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    // A proxy can answer with a page instead of JSON
    const error: Partial<AdminOrderActionErrorResponse | AssignDriverErrorResponse> | null = await response
      .json()
      .catch(() => null);
    throw new OrderActionError(response.status, error?.code);
  }

  const result: AdminOrderActionResponse | CloseFailureResponse | AssignDriverResponse =
    await response.json();
  // Not our API's answer, so we don't know what happened
  if (result?.success !== true) throw new OrderActionError(undefined);
  return result.data;
}

export const fetchDriverOptions = (
  orderId: string,
  query: DriverOptionsQuery,
  signal?: AbortSignal,
) =>
  getJson<DriverOptionsResponse>(
    `/api/admin/orders/${encodeURIComponent(orderId)}/driver-options?${serializeDriverOptionsQuery(query)}`,
    signal,
  );

export const fetchDeliveryTrip = (tripId: string, signal?: AbortSignal) =>
  getJson<AdminDeliveryTripResponse>(
    `/api/admin/delivery-trips/${encodeURIComponent(tripId)}`,
    signal,
  );

export async function sendDispatch(
  tripId: string,
  expectedAttemptIds: string[],
): Promise<DispatchedTrip> {
  const response = await fetch(`/api/admin/delivery-trips/${encodeURIComponent(tripId)}/dispatch`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ expectedAttemptIds }),
  });

  if (!response.ok) {
    // A proxy can answer with a page instead of JSON
    const error: { code?: DispatchConflictCode } | null = await response.json().catch(() => null);
    throw new DispatchError(response.status, error?.code);
  }

  const result: DispatchTripResponse = await response.json();
  // Not our API's answer, so we don't know what happened
  if (result?.success !== true) throw new DispatchError(undefined);
  return result.data;
}

export async function sendWithdrawal(
  orderId: string,
  body: { expectedAttemptId: string; expectedTripId: string; reason: string },
): Promise<WithdrawnAssignment> {
  const response = await fetch(
    `/api/admin/orders/${encodeURIComponent(orderId)}/withdraw-assignment`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
  );

  if (!response.ok) {
    // A proxy can answer with a page instead of JSON
    const error: { code?: WithdrawalConflictCode } | null = await response.json().catch(() => null);
    throw new WithdrawalError(response.status, error?.code);
  }

  const result: WithdrawAssignmentResponse = await response.json();
  // Not our API's answer, so we don't know what happened
  if (result?.success !== true) throw new WithdrawalError(undefined);
  return result.data;
}

export const fetchDeliveryOptions = (signal?: AbortSignal) =>
  getJson<DeliveryOptionsResponse>("/api/admin/delivery-options", signal);
