import { mutationOptions, type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query";
import { hideDataOnAccessError } from "@/features/admin-orders/_utils/admin-orders-query.utils";
import { updateAdminCustomer } from "../_services/admin-customers-client.service";
import type { UpdateAdminCustomerRequest } from "../_types/admin-customers.types";
import { adminCustomersKeys } from "../_utils/admin-customers-query.utils";
import { adminCustomerOptions } from "./use-admin-customer";

export const updateCustomerOptions = (client: QueryClient, userId: string, customerId: string) => {
  const mutationKey = ["admin", userId, "customers", "update", customerId] as const;
  const { queryKey } = adminCustomerOptions(userId, customerId);

  // The profile and every list. The order history didn't change, orders keep their own copy
  const refresh = () => {
    void client.invalidateQueries({ queryKey, exact: true });
    void client.invalidateQueries({ queryKey: adminCustomersKeys.lists(userId) });
  };

  return mutationOptions({
    mutationKey,
    mutationFn: (data: UpdateAdminCustomerRequest) =>
      hideDataOnAccessError(
        { client, queryKey: mutationKey },
        userId,
        updateAdminCustomer(customerId, data),
      ),
    // Offline should fail right away, instead of saving later by surprise
    networkMode: "always",
    // The first try could have worked, so only a person may try again
    retry: false,
    onSuccess: async (saved) => {
      // An answer that is still on its way has the old name
      await client.cancelQueries({ queryKey, exact: true });
      // Show what the server saved, even if loading it again fails
      client.setQueryData(queryKey, (old) => old && { ...old, data: { ...old.data, ...saved } });
      refresh();
    },
    onError: ({ cause }) => {
      // The data was already hidden for 401 and 403. Nothing changed for 400 and 415
      if (cause === 401 || cause === 403 || cause === 400 || cause === 415) return;
      // It changed, it's gone, or it may have been saved without an answer
      refresh();
    },
  });
};

export const useUpdateCustomer = (userId: string, customerId: string) =>
  useMutation(updateCustomerOptions(useQueryClient(), userId, customerId));
