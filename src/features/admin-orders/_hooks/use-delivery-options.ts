import { queryOptions, skipToken, useQuery } from "@tanstack/react-query";
import { fetchDeliveryOptions } from "../_services/admin-orders-client.service";
import {
  adminOrdersKeys,
  hideDataOnAccessError,
  shouldRetry,
} from "../_utils/admin-orders-query.utils";

export const deliveryOptionsOptions = (userId = "") =>
  queryOptions({
    queryKey: adminOrdersKeys.deliveryOptions(userId),
    queryFn: userId
      ? (context) => hideDataOnAccessError(context, userId, fetchDeliveryOptions(context.signal))
      : skipToken,
    // Drivers rarely change
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    retry: shouldRetry,
  });

export function useDeliveryOptions(userId: string | undefined) {
  return useQuery(deliveryOptionsOptions(userId));
}
