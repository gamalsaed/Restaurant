import { queryOptions, skipToken, useQuery } from "@tanstack/react-query";
import { fetchAdminOrderDetails } from "../_services/admin-orders-client.service";
import { adminOrdersKeys, hideDataOnAccessError, shouldRetry } from "../_utils/admin-orders-query.utils";

type UseAdminOrderDetailsOptions = {
  // From the session the server checked. Nothing loads without it
  userId: string | undefined;
  // Order.id, not the number people see
  orderId: string;
};

export const adminOrderDetailsOptions = ({ userId = "", orderId }: UseAdminOrderDetailsOptions) =>
  queryOptions({
    queryKey: adminOrdersKeys.detail(userId, orderId),
    queryFn: userId
      ? (context) =>
          hideDataOnAccessError(context, userId, fetchAdminOrderDetails(orderId, context.signal))
      : skipToken,
    // The same times as the orders list
    staleTime: 10 * 1000,
    gcTime: 5 * 60 * 1000,
    refetchOnWindowFocus: true,
    // Only while the driver has it, that is when it can end without this admin doing anything
    refetchInterval: ({ state }) =>
      state.data?.data.status === "OUT_FOR_DELIVERY" && !(Number(state.error?.cause) < 500)
        ? 10 * 1000
        : false,
    retry: shouldRetry,
  });

export function useAdminOrderDetails(options: UseAdminOrderDetailsOptions) {
  return useQuery(adminOrderDetailsOptions(options));
}
