import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRestaurantAvailability } from "@/features/restaurant-availability/_hooks/use-restaurant-availability";
import { showRefusal } from "@/features/restaurant-availability/_utils/availability.utils";
import type { VersionedAddress } from "@/shared/_types/address.types";
import { fetchDeliveryQuote } from "../_services/delivery-quote-client.service";
import { getProblem, isAddressProblem, PlaceOrderError } from "../_utils/place-order.utils";

export const getQuoteKey = (userId: string | undefined) => ["delivery-quote", userId];

export function useDeliveryQuote(
  userId: string | undefined,
  address: VersionedAddress | undefined,
) {
  const client = useQueryClient();
  const { isOpen } = useRestaurantAvailability();

  // The address on the screen is old, load the saved one
  const reloadAddresses = () => client.invalidateQueries({ queryKey: ["addresses", userId] });

  return useQuery({
    // The version and the zone's fee are in the key, so an edited address is asked about again.
    // The cart isn't, it doesn't change the delivery
    queryKey: [...getQuoteKey(userId), address?.id, address?.version, address?.deliveryFee],
    // Nothing is asked for guests, or while no order can be placed
    queryFn:
      userId && address && isOpen
        ? async ({ signal }) => {
            const quote = await fetchDeliveryQuote(address.id, signal).catch((error: Error) => {
              const problem = getProblem(error);
              // It closed since the last check
              showRefusal(client, problem);
              // It may have been moved or deleted since it was loaded
              if (isAddressProblem(problem)) reloadAddresses();
              throw error;
            });
            // A fee for a newer version must never show under the older address
            if (quote.addressVersion !== address.version) {
              reloadAddresses();
              throw new PlaceOrderError("DELIVERY_ADDRESS_CHANGED");
            }
            return quote;
          }
        : skipToken,
    // The server checks the fee again when the order is placed
    staleTime: 5 * 60 * 1000,
    // Every new question can use routing quota, so only the customer retries
    retry: false,
    refetchOnWindowFocus: (query) => query.state.status !== "error",
    // Offline should show the retry button, not load forever
    networkMode: "always",
  });
}
