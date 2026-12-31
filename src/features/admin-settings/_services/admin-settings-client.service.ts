import type { SettingsConflictCode } from "@/shared/_utils/service-error.utils";
import type {
  AdminSettingsResponse,
  AdminSettingsUpdateResponse,
  UpdateSettingsRequest,
} from "../_types/admin-settings.types";

// Runs in the browser. admin-settings.service.ts is the server's part

const url = "/api/admin/settings";

export class SettingsRequestError extends Error {
  constructor(
    status: number,
    // Only with a 409
    public readonly code?: SettingsConflictCode,
    // Only with a 400: the names of the fields that were refused
    public readonly fields: string[] = [],
  ) {
    super("Request failed", { cause: status });
  }
}

export async function fetchAdminSettings(signal?: AbortSignal): Promise<AdminSettingsResponse> {
  const response = await fetch(url, { signal });
  // The status is enough to pick a message, the server's own text stays out of the page
  if (!response.ok) throw new Error("Request failed", { cause: response.status });
  return response.json();
}

export async function updateAdminSettings(data: UpdateSettingsRequest) {
  const response = await fetch(url, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    // A proxy can answer with a page instead of JSON
    const body = await response.json().catch(() => null);
    throw new SettingsRequestError(response.status, body?.code, Object.keys(body?.fields ?? {}));
  }
  const result: AdminSettingsUpdateResponse = await response.json();
  return result.data;
}
