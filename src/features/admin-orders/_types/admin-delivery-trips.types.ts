import type { DeliveryTripStatus } from "@/generated/prisma/enums";

// Why a trip can't leave now
export type DispatchBlocker =
  | "TRIP_NOT_PREPARING"
  | "TRIP_EMPTY"
  | "DRIVER_NOT_ELIGIBLE"
  | "DRIVER_UNAVAILABLE"
  | "DRIVER_BUSY"
  // An order in it isn't in progress
  | "ORDER_STATE_CONFLICT";

export type DeliveryTripSummary = {
  id: string;
  status: DeliveryTripStatus;
  // Orders still in it
  orderCount: number;
  // null when it can leave. Only for showing, dispatching checks again
  dispatchBlocker: DispatchBlocker | null;
};

// An order still waiting or on the road with this trip. Money is a string like "164.00"
export type AdminDeliveryTripOrder = {
  attemptId: string;
  id: string;
  number: number;
  address: { formattedAddress: string; landmark: string | null; zoneName: string | null } | null;
  total: string;
  // What the driver still has to take from the customer
  cashToCollect: string;
};

export type AdminDeliveryTrip = {
  id: string;
  status: DeliveryTripStatus;
  driver: { id: string; number: number; name: string };
  orderCount: number;
  totalCashToCollect: string;
  orders: AdminDeliveryTripOrder[];
  dispatchBlocker: DispatchBlocker | null;
};

export type DispatchTripInput = {
  tripId: string;
  adminId: string;
  // Every attempt the admin saw in the trip
  expectedAttemptIds: string[];
};

export type DispatchedTrip = {
  id: string;
  status: "ON_THE_WAY";
  driverId: string;
  dispatchedAt: string;
  orders: {
    id: string;
    number: number;
    attemptId: string;
    status: "OUT_FOR_DELIVERY";
    eventId: string;
  }[];
};

export type WithdrawAssignmentInput = {
  orderId: string;
  adminId: string;
  // What the admin was looking at
  expectedAttemptId: string;
  expectedTripId: string;
  reason: string | null;
};

export type WithdrawnAssignment = {
  orderId: string;
  orderNumber: number;
  status: "IN_PROGRESS";
  attemptId: string;
  tripId: string;
  driverId: string;
  // CANCELLED when this was its last order
  tripStatus: "PREPARING" | "CANCELLED";
  remainingOrders: number;
  eventId: string;
  updatedAt: string;
};

export type WithdrawAssignmentResponse = { success: true; data: WithdrawnAssignment };
export type AdminDeliveryTripResponse = { success: true; data: AdminDeliveryTrip };
export type DispatchTripResponse = { success: true; data: DispatchedTrip };
