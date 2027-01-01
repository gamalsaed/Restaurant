import type { z } from "zod";
import type { createCouponSchema, updateCouponSchema } from "../_schemas/admin-coupons.schema";

export type CouponState = "ACTIVE" | "UPCOMING" | "EXPIRED" | "DISABLED";

export type CreateCouponData = z.output<typeof createCouponSchema>;
export type UpdateCouponData = z.output<typeof updateCouponSchema>;
export type CouponChanges = Omit<CreateCouponData, "code"> | { isActive: boolean };

export type AdminCoupon = CreateCouponData & {
  id: string;
  isActive: boolean;
  // Today at the restaurant
  state: CouponState;
  // Without rejected and cancelled orders
  uses: number;
  // Goes back with a change, so the server can tell if someone else changed the coupon since
  version: string;
};

export type CouponsResponse = { success: true; data: AdminCoupon[] };
export type CouponResponse = { success: true; data: AdminCoupon };
