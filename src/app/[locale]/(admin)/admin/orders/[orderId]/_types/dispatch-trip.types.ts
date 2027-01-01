import type { RestaurantFormat } from "./order-details.types";

export type DispatchTripProps = RestaurantFormat & {
  // From the session the server checked
  userId: string;
  tripId: string;
  // A delivery the admin expects to be in it
  attemptId?: string;
  // Back to wherever it was opened from
  onClose: () => void;
  // After the server saved it
  onDispatched: () => void;
};
