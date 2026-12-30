import type { CustomerConflictCode } from "@/shared/_utils/service-error.utils";
import { adminCustomerParamsSchema } from "../_schemas/admin-customers.schema";
import type {
  AccountChange,
  AdminCustomerAccountResponse,
  AdminCustomerOrdersResponse,
  AdminCustomerResponse,
  AdminCustomersQuery,
  AdminCustomersResponse,
  AdminCustomerUpdateResponse,
  UpdateAdminCustomerRequest,
} from "../_types/admin-customers.types";
import { serializeAdminCustomersQuery } from "../_utils/admin-customers-query.utils";

// Runs in the browser. admin-customers.service.ts is the server's part

export class CustomerRequestError extends Error {
  constructor(
    status: number,
    // Only with a 409
    public readonly code?: CustomerConflictCode,
  ) {
    super("Request failed", { cause: status });
  }
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  // The status is enough to pick a message, the server's own text stays out of the page
  if (!response.ok) throw new Error("Request failed", { cause: response.status });
  return response.json();
}

function getCustomerUrl(customerId: string) {
  // A broken link. It fails the way the API would answer, without asking it
  if (!adminCustomerParamsSchema.safeParse({ customerId }).success) {
    throw new Error("Invalid customer id", { cause: 400 });
  }
  return `/api/admin/customers/${encodeURIComponent(customerId)}`;
}

export const fetchAdminCustomers = (query: AdminCustomersQuery, signal?: AbortSignal) =>
  getJson<AdminCustomersResponse>(
    `/api/admin/customers?${serializeAdminCustomersQuery(query)}`,
    signal,
  );

export const fetchAdminCustomer = async (customerId: string, signal?: AbortSignal) =>
  getJson<AdminCustomerResponse>(getCustomerUrl(customerId), signal);

export const fetchAdminCustomerOrders = async (
  customerId: string,
  page: number,
  signal?: AbortSignal,
) =>
  getJson<AdminCustomerOrdersResponse>(`${getCustomerUrl(customerId)}/orders?page=${page}`, signal);

// The code picks a message. A proxy can answer with a page instead of JSON
async function getRequestError(response: Response) {
  const body = await response.json().catch(() => null);
  return new CustomerRequestError(response.status, body?.code);
}

export async function updateAdminCustomer(customerId: string, data: UpdateAdminCustomerRequest) {
  const response = await fetch(getCustomerUrl(customerId), {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw await getRequestError(response);
  const result: AdminCustomerUpdateResponse = await response.json();
  return result.data;
}

// The action is the last part of the path, only a suspension has something to send
export async function changeCustomerAccount(
  customerId: string,
  { action, ...data }: AccountChange,
) {
  const response = await fetch(`${getCustomerUrl(customerId)}/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw await getRequestError(response);
  const result: AdminCustomerAccountResponse = await response.json();
  return result.data;
}
