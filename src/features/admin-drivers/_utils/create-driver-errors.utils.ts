import type { DriverAccountConflictCode } from "@/shared/_utils/service-error.utils";

// The field a taken value belongs to, and its message
export const driverConflictFields = {
  EMAIL_TAKEN: { field: "email", message: "emailTaken" },
  USERNAME_TAKEN: { field: "username", message: "usernameTaken" },
} as const satisfies Record<DriverAccountConflictCode, unknown>;

// The message for any other failure. The status is in "cause"
export function getCreateDriverProblem({ cause }: Error) {
  // Without a status there was no answer, so the account may have been made
  if (!cause) return "network";
  if (cause === 401) return "unauthorized";
  if (cause === 403) return "forbidden";
  if (cause === 400 || cause === 415) return "invalid";
  return "failed";
}
