import { mutationOptions, type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  adminOrdersKeys,
  hideDataOnAccessError,
} from "@/features/admin-orders/_utils/admin-orders-query.utils";
import { createDriver } from "../_services/admin-drivers-client.service";
import type { CreateDriverRequest } from "../_types/admin-drivers.types";
import { adminDriversKeys } from "../_utils/admin-drivers-query.utils";

export const createDriverOptions = (client: QueryClient, userId: string) => {
  const mutationKey = ["admin", userId, "drivers", "create"] as const;

  // Every driver list with its statistics, and the drivers an order can be given to.
  // The lists keep their own search and filters
  const refresh = () => {
    void client.invalidateQueries({ queryKey: adminDriversKeys.lists(userId) });
    void client.invalidateQueries({ queryKey: adminOrdersKeys.deliveryOptions(userId) });
    void client.invalidateQueries({ queryKey: adminOrdersKeys.allDriverOptions(userId) });
  };

  return mutationOptions({
    mutationKey,
    mutationFn: (data: CreateDriverRequest) =>
      hideDataOnAccessError({ client, queryKey: mutationKey }, userId, createDriver(data)),
    // Offline should fail right away, instead of creating the account later by surprise
    networkMode: "always",
    // The first try could have worked, so only a person may try again
    retry: false,
    // The request has a password, so don't keep it once the form is done with it
    gcTime: 0,
    onSuccess: refresh,
    onError: ({ cause }) => {
      // Nothing was saved for these
      if (cause === 400 || cause === 401 || cause === 403 || cause === 415) return;
      // It may have been saved without an answer, or a lost try before this one made it
      refresh();
    },
  });
};

export const useCreateDriver = (userId: string) =>
  useMutation(createDriverOptions(useQueryClient(), userId));
