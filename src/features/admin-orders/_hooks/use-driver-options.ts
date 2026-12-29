import { keepPreviousData, queryOptions, useQuery } from "@tanstack/react-query";
import { fetchDriverOptions } from "../_services/admin-orders-client.service";
import type { DriverOptionsQuery } from "../_types/admin-order-drivers.types";
import { adminOrdersKeys, hideDataOnAccessError, shouldRetry } from "../_utils/admin-orders-query.utils";

type UseDriverOptionsOptions = {
  // From the session the server checked
  userId: string;
  // Order.id, not the number people see
  orderId: string;
  query: DriverOptionsQuery;
};

export const driverOptionsOptions = ({ userId, orderId, query }: UseDriverOptionsOptions) =>
  queryOptions({
    queryKey: adminOrdersKeys.driverOptions(userId, orderId, query),
    queryFn: async (context) => {
      try {
        return await hideDataOnAccessError(
          context,
          userId,
          fetchDriverOptions(orderId, query, context.signal),
        );
      } catch (error) {
        // The order itself is gone, so let the page find out too
        if (error instanceof Error && error.cause === 404) {
          const queryKey = adminOrdersKeys.detail(userId, orderId);
          context.client.invalidateQueries({ queryKey, exact: true });
        }
        throw error;
      }
    },
    // The old drivers stay in place, but can't be chosen, while another page or search loads
    placeholderData: keepPreviousData,
    // A driver can become busy any moment, so ask again each time the list is opened
    staleTime: 0,
    gcTime: 5 * 60 * 1000,
    refetchOnWindowFocus: true,
    // Offline should show the error. By default it would wait, and the old list would look fresh
    networkMode: "always",
    retry: shouldRetry,
  });

export function useDriverOptions(options: UseDriverOptionsOptions) {
  return useQuery(driverOptionsOptions(options));
}
