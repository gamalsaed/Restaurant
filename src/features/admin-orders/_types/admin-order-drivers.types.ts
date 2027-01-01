import type { z } from "zod";
import type { DeliveryAttemptStatus, DeliveryTripStatus } from "@/generated/prisma/enums";
import type {
  ConflictCode,
  DriverConflictCode,
  TripConflictCode,
} from "@/shared/_utils/service-error.utils";
import type { driverOptionsQuerySchema } from "../_schemas/admin-order-drivers.schema";
import type { AdminOrderActionInput, AdminOrderActionResult } from "./admin-order-actions.types";
import type { AdminOrderDriver, Pagination } from "./admin-orders.types";

// Types only, so client components can import this file

export type DriverOptionsQuery = z.output<typeof driverOptionsQuerySchema>;

export type DriverAvailability = "AVAILABLE" | "BUSY" | "UNAVAILABLE";

// Only for giving orders. The other pages still show a preparing driver as busy
export type DriverAssignmentAvailability = DriverAvailability | "PREPARING";

// What the driver is doing, as their own app shows it. Their switch is kept apart, in isAvailable
export type DriverOperationalState = "AVAILABLE" | "PREPARING" | "ON_THE_WAY" | "UNAVAILABLE";

export type DriverOption = AdminOrderDriver & {
  phone: string | null;
  // The driver's own switch. They can be busy while it's on
  isAvailable: boolean;
  activeOrders: number;
  availability: DriverAssignmentAvailability;
  // The trip that hasn't ended, also while the switch is off
  openTrip: { id: string; status: DeliveryTripStatus } | null;
  // For this order. A preparing driver takes a new one, not one that has to leave right away
  canAssign: boolean;
};

export type DriverOptionsPage = { data: DriverOption[]; pagination: Pagination };
export type DriverOptionsResponse = DriverOptionsPage & { success: true };

export type AssignDriverInput = AdminOrderActionInput & { driverId: string };
export type ReassignDriverInput = AssignDriverInput & { expectedAttemptId: string };
export type ReplaceDriverInput = ReassignDriverInput & {
  reason: string | null;
  // Every delivery still in the trip, to move all of them
  expectedTripAttemptIds?: string[];
};

export type AssignedDriverResult = AdminOrderActionResult & {
  deliveryAttempt: {
    id: string;
    attemptNumber: number;
    status: DeliveryAttemptStatus;
    assignedAt: string;
    // From assigning, and from replacing the driver of a trip order
    tripId?: string;
    driver: AdminOrderDriver & { phone: string | null };
  };
};

export type AssignDriverResponse = { success: true; data: AssignedDriverResult };

export type ReplacedDriverResult = AssignedDriverResult & {
  // Their page and history changed too
  previousDriverId: string;
  // Only for an order of a trip: everything that moved, this order included
  transferredOrders?: { id: string; number: number; attemptId: string; eventId: string }[];
};
export type ReplaceDriverResponse = { success: true; data: ReplacedDriverResult };

// code comes only with a 409
export type AssignDriverErrorResponse = {
  error: string;
  code?: ConflictCode | DriverConflictCode | Extract<TripConflictCode, "TRIP_CHANGED">;
};
