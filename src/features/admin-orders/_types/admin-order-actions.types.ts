import type { FailureResolution, OrderAction, OrderStatus } from "@/generated/prisma/enums";
import type { ConflictCode } from "@/shared/_utils/service-error.utils";

// Types only, so client components can import this file

export type AdminOrderAction = Extract<
  OrderAction,
  "ACCEPTED" | "REJECTED" | "CANCELLED" | "FAILURE_CLOSED" | "ASSIGNED" | "REASSIGNED"
>;

export type AdminOrderActionInput = {
  orderId: string;
  // Must come from requireAdmin, never from the request
  adminId: string;
};

export type AdminOrderReasonInput = AdminOrderActionInput & { reason: string };

export type AdminOrderActionResult = {
  id: string;
  number: number;
  status: OrderStatus;
  action: AdminOrderAction;
  eventId: string;
  updatedAt: string;
};

export type ClosedFailureResult = AdminOrderActionResult & {
  deliveryAttempt: {
    id: string;
    attemptNumber: number;
    resolution: FailureResolution;
    resolutionNote: string;
    resolvedAt: string;
  };
};

export type AdminOrderActionResponse = { success: true; data: AdminOrderActionResult };
export type CloseFailureResponse = { success: true; data: ClosedFailureResult };

// What the browser asks for. The names are the last part of each API route
export type OrderReasonAction = "reject" | "cancel" | "close-failure";
export type DriverActionName = "assign" | "reassign" | "replace-driver";
export type OrderActionName = "accept" | OrderReasonAction | DriverActionName;
export type OrderActionRequest =
  | { action: "accept" }
  | { action: "assign"; driverId: string }
  // The failure the admin was looking at when they chose the driver
  | { action: "reassign"; driverId: string; expectedAttemptId: string }
  // The delivery the admin saw, and an optional note for the other admins
  | {
      action: "replace-driver";
      driverId: string;
      expectedAttemptId: string;
      // Moves every order still in the trip
      expectedTripAttemptIds?: string[];
      reason?: string;
    }
  | { action: OrderReasonAction; reason: string };

// code comes only with a 409
export type AdminOrderActionErrorResponse = { error: string; code?: ConflictCode };
