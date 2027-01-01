import type { DeliveryTripStatus } from "@/generated/prisma/enums";
import type {
  DriverAssignmentAvailability,
  DriverAvailability,
  DriverOperationalState,
} from "../_types/admin-order-drivers.types";

// The driver's own switch comes first: they stay unavailable after finishing the order they have
export function getDriverAvailability(isAvailable: boolean, activeOrders: number): DriverAvailability {
  if (!isAvailable) return "UNAVAILABLE";
  return activeOrders > 0 ? "BUSY" : "AVAILABLE";
}

type AssignmentState = {
  isAvailable: boolean;
  // Every order the driver has now, in a trip or not
  activeOrders: number;
  // The trip that hasn't ended, with the number of orders still in it
  openTrip: { status: DeliveryTripStatus; activeOrders: number } | null;
};

// For the driver's own app. The switch doesn't hide work they already have
export function getDriverState({
  isAvailable,
  activeOrders,
  openTrip,
}: AssignmentState): DriverOperationalState {
  const waiting = openTrip?.status === "PREPARING" ? openTrip.activeOrders : 0;
  // Every order that isn't waiting has left with them, also one from before trips
  if (openTrip?.status === "ON_THE_WAY" || activeOrders > waiting) return "ON_THE_WAY";
  if (waiting > 0) return "PREPARING";
  return isAvailable ? "AVAILABLE" : "UNAVAILABLE";
}

// For giving orders. Unlike above, a driver who hasn't left yet can take more
export function getAssignmentAvailability({
  isAvailable,
  activeOrders,
  openTrip,
}: AssignmentState): DriverAssignmentAvailability {
  if (!isAvailable) return "UNAVAILABLE";
  if (openTrip?.status === "ON_THE_WAY") return "BUSY";
  // An order outside the trip has no trip to wait for, it is already on the road
  if (activeOrders > (openTrip?.activeOrders ?? 0)) return "BUSY";
  return openTrip ? "PREPARING" : "AVAILABLE";
}
