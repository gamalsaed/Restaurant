import type {
  DeliveryFailureInput,
  DeliveryReceipt,
  DriverAccount,
  DriverHistoryPage,
  DriverHistoryQuery,
  DriverOrderDetails,
  DriverOrders,
} from "@/shared/_types/driver-orders.types";

// Runs in the browser

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/driver/${path}`, init);
  if (!response.ok) {
    // Only a conflict has a code. The server's own text stays out of the page
    const body = await response.json().catch(() => null);
    throw new Error(body?.code ?? "Request failed", { cause: response.status });
  }
  return response.json();
}

const send = <T,>(method: "POST" | "PATCH", path: string, body: unknown) =>
  request<T>(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

const orderPath = (attemptId: string) => `orders/${encodeURIComponent(attemptId)}`;

export const fetchAccount = (signal: AbortSignal) => request<DriverAccount>("me", { signal });

export const fetchOrders = (signal: AbortSignal) => request<DriverOrders>("orders", { signal });

export const fetchOrder = (attemptId: string, signal: AbortSignal) =>
  request<DriverOrderDetails>(orderPath(attemptId), { signal });

export const fetchHistory = ({ outcome, page, limit }: DriverHistoryQuery, signal: AbortSignal) =>
  request<DriverHistoryPage>(
    `history?${new URLSearchParams({ outcome, page: String(page), limit: String(limit) })}`,
    { signal },
  );

export const sendAvailability = (isAvailable: boolean, availabilityVersion: string) =>
  send<Pick<DriverAccount, "isAvailable" | "availability" | "availabilityVersion">>(
    "PATCH",
    "availability",
    { isAvailable, expected: { availabilityVersion } },
  );

export const sendDelivered = (attemptId: string) =>
  send<DeliveryReceipt>("POST", `${orderPath(attemptId)}/deliver`, { cashCollected: true });

export const sendFailed = (attemptId: string, failure: DeliveryFailureInput) =>
  send<DeliveryReceipt>("POST", `${orderPath(attemptId)}/fail`, failure);
