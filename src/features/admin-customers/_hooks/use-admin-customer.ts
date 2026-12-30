import { queryOptions, useQuery } from "@tanstack/react-query";
import {
  hideDataOnAccessError,
  shouldRetry,
} from "@/features/admin-orders/_utils/admin-orders-query.utils";
import {
  fetchAdminCustomer,
  fetchAdminCustomerOrders,
} from "../_services/admin-customers-client.service";
import { adminCustomersKeys } from "../_utils/admin-customers-query.utils";

// userId comes from the session the server checked, customerId from the URL
export const adminCustomerOptions = (userId: string, customerId: string) =>
  queryOptions({
    queryKey: adminCustomersKeys.detail(userId, customerId),
    queryFn: (context) =>
      hideDataOnAccessError(context, userId, fetchAdminCustomer(customerId, context.signal)),
    retry: shouldRetry,
  });

export const adminCustomerOrdersOptions = (userId: string, customerId: string, page: number) =>
  queryOptions({
    queryKey: adminCustomersKeys.orders(userId, customerId, page),
    queryFn: (context) =>
      hideDataOnAccessError(
        context,
        userId,
        fetchAdminCustomerOrders(customerId, page, context.signal),
      ),
    // Keep the old page only while moving to another page of the same customer.
    // This has to stay an inline function, or TanStack Query reuses the old result without asking again
    placeholderData: (previousData, previousQuery) => {
      if (!previousQuery) return undefined;
      const [, previousUserId, , , previousCustomerId] = previousQuery.queryKey;
      return previousUserId === userId && previousCustomerId === customerId
        ? previousData
        : undefined;
    },
    retry: shouldRetry,
  });

export const useAdminCustomer = (userId: string, customerId: string) =>
  useQuery(adminCustomerOptions(userId, customerId));

export const useAdminCustomerOrders = (userId: string, customerId: string, page: number) =>
  useQuery(adminCustomerOrdersOptions(userId, customerId, page));
