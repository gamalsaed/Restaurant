import type { AccountChange } from "@/features/admin-customers/_types/admin-customers.types";
import type {
  DriverAccountConflictCode,
  DriverEditConflictCode,
  DriverManageConflictCode,
} from "@/shared/_utils/service-error.utils";
import { adminDriverParamsSchema } from "../_schemas/admin-drivers.schema";
import type {
  AdminDriverAccountResponse,
  AdminDriverAvailabilityResponse,
  AdminDriverHistoryResponse,
  AdminDriverResponse,
  AdminDriversQuery,
  AdminDriversResponse,
  AdminDriverUpdateResponse,
  CreateDriverRequest,
  CreateDriverResponse,
  UpdateAdminDriverRequest,
  UpdateDriverAvailability,
} from "../_types/admin-drivers.types";
import { serializeAdminDriversQuery } from "../_utils/admin-drivers-query.utils";

// Runs in the browser. admin-drivers.service.ts is the server's part

export class DriverRequestError extends Error {
  constructor(
    status: number,
    // Only with a 409
    public readonly code?: DriverAccountConflictCode,
  ) {
    super("Request failed", { cause: status });
  }
}

export async function createDriver(data: CreateDriverRequest): Promise<CreateDriverResponse> {
  const response = await fetch("/api/admin/drivers", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    // A proxy can answer with a page instead of JSON
    const body = await response.json().catch(() => null);
    throw new DriverRequestError(response.status, body?.code);
  }
  return response.json();
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  // The status is enough to pick a message, the server's own text stays out of the page
  if (!response.ok) throw new Error("Request failed", { cause: response.status });
  return response.json();
}

function getDriverUrl(driverId: string) {
  // A broken link. It fails the way the API would answer, without asking it
  if (!adminDriverParamsSchema.safeParse({ driverId }).success) {
    throw new Error("Invalid driver id", { cause: 400 });
  }
  return `/api/admin/drivers/${encodeURIComponent(driverId)}`;
}

export const fetchAdminDrivers = (query: AdminDriversQuery, signal?: AbortSignal) =>
  getJson<AdminDriversResponse>(`/api/admin/drivers?${serializeAdminDriversQuery(query)}`, signal);

export const fetchAdminDriver = async (driverId: string, signal?: AbortSignal) =>
  getJson<AdminDriverResponse>(getDriverUrl(driverId), signal);

export const fetchAdminDriverHistory = async (
  driverId: string,
  page: number,
  signal?: AbortSignal,
) => getJson<AdminDriverHistoryResponse>(`${getDriverUrl(driverId)}/history?page=${page}`, signal);

export class DriverEditError extends Error {
  constructor(
    status: number,
    // Only with a 409
    public readonly code?: DriverEditConflictCode,
  ) {
    super("Request failed", { cause: status });
  }
}

export async function updateDriver(driverId: string, data: UpdateAdminDriverRequest) {
  const response = await fetch(getDriverUrl(driverId), {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    // A proxy can answer with a page instead of JSON
    const body = await response.json().catch(() => null);
    throw new DriverEditError(response.status, body?.code);
  }
  const result: AdminDriverUpdateResponse = await response.json();
  return result.data;
}

// From an account action or the availability switch
export class DriverManageError extends Error {
  constructor(
    status: number,
    // Only with a 409
    public readonly code?: DriverManageConflictCode,
  ) {
    super("Request failed", { cause: status });
  }
}

async function sendChange<T>(url: string, method: "POST" | "PATCH", data: object) {
  const response = await fetch(url, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    // A proxy can answer with a page instead of JSON
    const body = await response.json().catch(() => null);
    throw new DriverManageError(response.status, body?.code);
  }
  const result: T = await response.json();
  return result;
}

// The action is the last part of the path, only a suspension has something to send
export async function changeDriverAccount(driverId: string, { action, ...data }: AccountChange) {
  const url = `${getDriverUrl(driverId)}/${action}`;
  return (await sendChange<AdminDriverAccountResponse>(url, "POST", data)).data;
}

export async function updateDriverAvailability(driverId: string, data: UpdateDriverAvailability) {
  const url = `${getDriverUrl(driverId)}/availability`;
  return (await sendChange<AdminDriverAvailabilityResponse>(url, "PATCH", data)).data;
}
