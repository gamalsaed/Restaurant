import type { QueryClient } from "@tanstack/react-query";
import type { PublicRestaurantSettings } from "@/shared/_types/restaurant-settings.types";
import type { AvailabilityStatus, OrderingRefusal } from "../_types/availability.types";

export const availabilityKey = ["restaurant-availability"] as const;

// The last answer counts while a new check is running, and after it failed
export function getAvailabilityStatus(
  settings: PublicRestaurantSettings | undefined,
  hasFailed: boolean,
): AvailabilityStatus {
  if (!settings) return hasFailed ? "unavailable" : "loading";
  if (!settings.isConfigured) return "unconfigured";
  return settings.isOpen ? "open" : "closed";
}

export function getRefusal(settings: PublicRestaurantSettings): OrderingRefusal | undefined {
  if (!settings.isConfigured) return "RESTAURANT_NOT_CONFIGURED";
  return settings.isOpen ? undefined : "RESTAURANT_CLOSED";
}

// The server refused an order, so don't wait for the next check to show why
export function showRefusal(client: QueryClient, problem: string) {
  if (problem !== "RESTAURANT_CLOSED" && problem !== "RESTAURANT_NOT_CONFIGURED") return;

  client.setQueryData<PublicRestaurantSettings>(availabilityKey, (settings) => {
    if (!settings) return settings;
    if (problem === "RESTAURANT_NOT_CONFIGURED") return { isConfigured: false, isOpen: false };
    return settings.isConfigured ? { ...settings, isOpen: false } : settings;
  });
  // Also stops an older check that could still answer "open"
  void client.invalidateQueries({ queryKey: availabilityKey });
}
