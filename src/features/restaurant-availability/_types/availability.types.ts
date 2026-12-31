export type AvailabilityStatus =
  // No answer yet
  | "loading"
  | "open"
  | "closed"
  | "unconfigured"
  // The check failed and there is nothing to go on
  | "unavailable";

export type OrderingRefusal = "RESTAURANT_CLOSED" | "RESTAURANT_NOT_CONFIGURED";

export type RestaurantAvailability = {
  status: AvailabilityStatus;
  // The only case where something new can be ordered
  isOpen: boolean;
  // Undefined until the first answer
  isConfigured: boolean | undefined;
  isLoading: boolean;
  // The last check failed, even if an older answer is still used
  isError: boolean;
  // "HH:mm", only information
  openingTime: string | null;
  closingTime: string | null;
  refetch: () => Promise<unknown>;
};
