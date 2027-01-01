import type {
  AdminCoupon,
  CouponChanges,
  CouponResponse,
  CouponsResponse,
  CreateCouponData,
} from "@/shared/_types/admin-coupons.types";

// Runs in the browser. The server's part is src/shared/_services/admin-coupons.service.ts

// The names of the messages under "Admin.Coupons.problems"
export type CouponProblem = "changed" | "codeTaken" | "missing" | "noAccess" | "failed";

const conflicts = new Map<unknown, CouponProblem>([
  ["COUPON_CHANGED", "changed"],
  ["COUPON_CODE_TAKEN", "codeTaken"],
]);
const statuses = new Map<unknown, CouponProblem>([
  [401, "noAccess"],
  [403, "noAccess"],
  [404, "missing"],
]);

export class CouponRequestError extends Error {
  readonly problem: CouponProblem;

  constructor(status: number, code?: unknown) {
    super("Request failed", { cause: status });
    this.problem = conflicts.get(code) ?? statuses.get(status) ?? "failed";
  }
}

// Without an answer it may have been saved, "failed" says so
export const getCouponProblem = (error: Error): CouponProblem =>
  error instanceof CouponRequestError ? error.problem : "failed";

async function getJson<T>(rest: string, options: RequestInit): Promise<T> {
  const response = await fetch(`/api/admin/coupons${rest}`, options);
  if (!response.ok) {
    // A proxy can answer with a page instead of JSON
    const body = await response.json().catch(() => null);
    throw new CouponRequestError(response.status, body?.code);
  }
  return response.json();
}

const send = (method: string, data: unknown): RequestInit => ({
  method,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(data),
});

export const fetchCoupons = (signal?: AbortSignal) => getJson<CouponsResponse>("", { signal });

export const addCoupon = (data: CreateCouponData) => getJson<CouponResponse>("", send("POST", data));

export const changeCoupon = ({ id, version }: AdminCoupon, changes: CouponChanges) =>
  getJson<CouponResponse>(
    `/${encodeURIComponent(id)}`,
    send("PATCH", { ...changes, expected: { version } }),
  );
