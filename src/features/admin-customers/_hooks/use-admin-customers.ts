import { queryOptions, useQuery } from "@tanstack/react-query";
import {
  hideDataOnAccessError,
  shouldRetry,
} from "@/features/admin-orders/_utils/admin-orders-query.utils";
import { fetchAdminCustomers } from "../_services/admin-customers-client.service";
import type { AdminCustomersQuery, AdminCustomersResponse } from "../_types/admin-customers.types";
import { adminCustomersKeys, isSameListExceptPage } from "../_utils/admin-customers-query.utils";

type CustomersResult = AdminCustomersResponse & {
  // Set while another search or filter loads. Only the statistics still hold then, not the rows
  isOtherList?: boolean;
};

// userId comes from the session the server checked
export const adminCustomersOptions = (userId: string, query: AdminCustomersQuery) =>
  queryOptions({
    queryKey: adminCustomersKeys.list(userId, query),
    queryFn: (context): Promise<CustomersResult> =>
      hideDataOnAccessError(context, userId, fetchAdminCustomers(query, context.signal)),
    // The statistics are the same for every list, so keep the last answer of this admin.
    // This has to stay an inline function, or TanStack Query reuses the old result without asking again
    placeholderData: (previousData, previousQuery) => {
      if (!previousData || !previousQuery) return undefined;
      const [, previousUserId, , , previous] = previousQuery.queryKey;
      if (previousUserId !== userId) return undefined;
      return { ...previousData, isOtherList: !isSameListExceptPage(previous, query) };
    },
    retry: shouldRetry,
  });

export const useAdminCustomers = (userId: string, query: AdminCustomersQuery) =>
  useQuery(adminCustomersOptions(userId, query));
