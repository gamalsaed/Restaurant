import { queryOptions } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import { fetchAvailability } from "../_services/availability-client.service";
import type { RestaurantAvailability } from "../_types/availability.types";
import { availabilityKey } from "../_utils/availability.utils";

// Only AvailabilityProvider runs this, so there is one timer for the whole customer app
export const availabilityOptions = queryOptions({
  queryKey: availabilityKey,
  queryFn: ({ signal }) => fetchAvailability(signal),
  // Stops by itself while the tab is hidden
  refetchInterval: 30_000,
  refetchOnWindowFocus: "always",
  refetchOnReconnect: "always",
  retry: 1,
  // Not isFetching, or everything that reads this would render again every 30 seconds
  notifyOnChangeProps: ["data", "isError", "errorUpdateCount", "isPaused"],
});

// What a component gets outside the provider. The customer layout always has it,
// and the server checks every order anyway
export const AvailabilityContext = createContext<RestaurantAvailability>({
  status: "open",
  isOpen: true,
  isConfigured: true,
  isLoading: false,
  isError: false,
  openingTime: null,
  closingTime: null,
  refetch: async () => {},
});

export const useRestaurantAvailability = () => useContext(AvailabilityContext);
