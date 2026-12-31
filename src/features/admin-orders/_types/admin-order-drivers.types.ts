import type { z } from "zod";
import type { DeliveryAttemptStatus } from "@/generated/prisma/enums";
import type { ConflictCode, DriverConflictCode } from "@/shared/_utils/service-error.utils";
import type { driverOptionsQuerySchema } from "../_schemas/admin-order-drivers.schema";
import type { AdminOrderActionInput, AdminOrderActionResult } from "./admin-order-actions.types";
import type { AdminOrderDriver, Pagination } from "./admin-orders.types";

// Types only, so client components can import this file

export type DriverOptionsQuery = z.output<typeof driverOptionsQuerySchema>;

export type DriverAvailability = "AVAILABLE" | "BUSY" | "UNAVAILABLE";

export type DriverOption = AdminOrderDriver & {
  phone: string | null;
  // The driver's own switch. They can be busy while it's on
  isAvailable: boolean;
  activeOrders: number;
  availability: DriverAvailability;
  canAssign: boolean;
};

export type DriverOptionsPage = { data: DriverOption[]; pagination: Pagination };
export type DriverOptionsResponse = DriverOptionsPage & { success: true };

export type AssignDriverInput = AdminOrderActionInput & { driverId: string };
export type ReassignDriverInput = AssignDriverInput & { expectedAttemptId: string };
export type ReplaceDriverInput = ReassignDriverInput & { reason: string | null };

export type AssignedDriverResult = AdminOrderActionResult & {
  deliveryAttempt: {
    id: string;
    attemptNumber: number;
    status: DeliveryAttemptStatus;
    assignedAt: string;
    driver: AdminOrderDriver & { phone: string | null };
  };
};

export type AssignDriverResponse = { success: true; data: AssignedDriverResult };

export type ReplacedDriverResult = AssignedDriverResult & {
  // Their page and history changed too
  previousDriverId: string;
};
export type ReplaceDriverResponse = { success: true; data: ReplacedDriverResult };

// code comes only with a 409
export type AssignDriverErrorResponse = { error: string; code?: ConflictCode | DriverConflictCode };
