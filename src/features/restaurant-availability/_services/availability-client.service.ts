import type { QueryClient } from "@tanstack/react-query";
import type { PublicRestaurantSettingsResponse } from "@/shared/_types/restaurant-settings.types";
import { availabilityKey, getRefusal } from "../_utils/availability.utils";

// Runs in the browser. Public, the same for guests and customers

export async function fetchAvailability(signal?: AbortSignal) {
  const response = await fetch("/api/restaurant/settings", { signal });
  if (!response.ok) throw new Error("Request failed", { cause: response.status });
  const { data }: PublicRestaurantSettingsResponse = await response.json();
  return data;
}

// Asked right before a new order, the last check can be half a minute old.
// Not through the query, that one waits while offline and the order would go out much later
export async function getRefusalNow(client: QueryClient) {
  try {
    const settings = await fetchAvailability(AbortSignal.timeout(5_000));
    client.setQueryData(availabilityKey, settings);
    return getRefusal(settings);
  } catch {
    // The server checks again when it gets the order
    return undefined;
  }
}
