import type { DriverAvailability } from "../_types/admin-order-drivers.types";

// The driver's own switch comes first: they stay unavailable after finishing the order they have
export function getDriverAvailability(isAvailable: boolean, activeOrders: number): DriverAvailability {
  if (!isAvailable) return "UNAVAILABLE";
  return activeOrders > 0 ? "BUSY" : "AVAILABLE";
}
