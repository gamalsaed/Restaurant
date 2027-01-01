import type {
  CreateStaffData,
  StaffChanges,
  StaffMember,
  StaffMemberResponse,
  StaffResponse,
} from "@/shared/_types/admin-staff.types";

// Runs in the browser. The server's part is src/shared/_services/admin-staff.service.ts

// The names of the messages under "Admin.Staff.problems"
export type StaffProblem =
  | "changed"
  | "emailTaken"
  | "ownAccess"
  | "delivery"
  | "missing"
  | "noAccess"
  | "failed";

const conflicts = new Map<unknown, StaffProblem>([
  ["STAFF_CHANGED", "changed"],
  ["EMAIL_TAKEN", "emailTaken"],
  ["STAFF_OWN_ACCESS", "ownAccess"],
  ["DRIVER_HAS_ACTIVE_DELIVERY", "delivery"],
]);
const statuses = new Map<unknown, StaffProblem>([
  [401, "noAccess"],
  [403, "noAccess"],
  [404, "missing"],
]);

export class StaffRequestError extends Error {
  readonly problem: StaffProblem;

  constructor(status: number, code?: unknown) {
    super("Request failed", { cause: status });
    this.problem = conflicts.get(code) ?? statuses.get(status) ?? "failed";
  }
}

// Without an answer it may have been saved, "failed" says so
export const getStaffProblem = (error: Error): StaffProblem =>
  error instanceof StaffRequestError ? error.problem : "failed";

async function getJson<T>(rest: string, options: RequestInit): Promise<T> {
  const response = await fetch(`/api/admin/staff${rest}`, options);
  if (!response.ok) {
    // A proxy can answer with a page instead of JSON
    const body = await response.json().catch(() => null);
    throw new StaffRequestError(response.status, body?.code);
  }
  return response.json();
}

const send = (method: string, data: unknown): RequestInit => ({
  method,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(data),
});

export const fetchStaff = (signal?: AbortSignal) => getJson<StaffResponse>("", { signal });

export const addStaff = (data: CreateStaffData) =>
  getJson<StaffMemberResponse>("", send("POST", data));

export const changeStaff = ({ id, version }: StaffMember, changes: StaffChanges) =>
  getJson<StaffMemberResponse>(
    `/${encodeURIComponent(id)}`,
    send("PATCH", { ...changes, expected: { version } }),
  );
