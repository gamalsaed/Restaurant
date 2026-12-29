import { useQuery } from "@tanstack/react-query";
import { useContext } from "react";
import { CartContext } from "@/shared/providers/cart-provider";
import { getSavedAddresses, getServerItems } from "../_actions/checkout.actions";
import { getCheckoutItems } from "../_utils/checkout";

export function useCheckout(userId: string | undefined) {
  const { items, isLoaded, reloadCart } = useContext(CartContext);

  // userId is in the keys so two accounts on one browser never share data
  const serverItems = useQuery({
    queryKey: ["checkout-items", userId],
    queryFn: () => getServerItems(),
    enabled: !!userId && isLoaded && items.length === 0,
  });
  const addresses = useQuery({
    queryKey: ["addresses", userId],
    queryFn: () => getSavedAddresses(),
    enabled: !!userId,
  });

  // isLoaded is false on the server, so localStorage is only read in the browser
  const isLoading = !isLoaded || serverItems.isLoading || addresses.isLoading;

  return {
    items: isLoading ? [] : getCheckoutItems(items, serverItems.data ?? []),
    // The items as they are saved now, another tab could have changed them
    getLatestItems: () => getCheckoutItems(reloadCart(), serverItems.data ?? []),
    addresses: addresses.data ?? [],
    isLoading,
    // Only the first load counts, a failed refetch shouldn't close a half-filled form
    isError: serverItems.isLoadingError || addresses.isLoadingError,
  };
}
