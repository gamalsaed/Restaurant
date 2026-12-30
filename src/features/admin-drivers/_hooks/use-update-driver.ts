import { mutationOptions, type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  adminOrdersKeys,
  hideDataOnAccessError,
} from "@/features/admin-orders/_utils/admin-orders-query.utils";
import { updateDriver } from "../_services/admin-drivers-client.service";
import type { UpdateAdminDriverRequest } from "../_types/admin-drivers.types";
import { adminDriversKeys } from "../_utils/admin-drivers-query.utils";
import { adminDriverOptions } from "./use-admin-driver";

export const updateDriverOptions = (client: QueryClient, userId: string, driverId: string) => {
  const mutationKey = ["admin", userId, "drivers", "update", driverId] as const;
  const { queryKey } = adminDriverOptions(userId, driverId);

  // Everywhere the name or the phone can show: this page, the drivers lists, every order's page,
  // list, board and driver choices, and the orders filter. The history rows have neither
  const refresh = () => {
    void client.invalidateQueries({ queryKey, exact: true });
    void client.invalidateQueries({ queryKey: adminDriversKeys.lists(userId) });
    void client.invalidateQueries({ queryKey: adminOrdersKeys.orders(userId) });
    void client.invalidateQueries({ queryKey: adminOrdersKeys.deliveryOptions(userId) });
  };

  return mutationOptions({
    mutationKey,
    mutationFn: (data: UpdateAdminDriverRequest) =>
      hideDataOnAccessError(
        { client, queryKey: mutationKey },
        userId,
        updateDriver(driverId, data),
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

export const useUpdateDriver = (userId: string, driverId: string) =>
  useMutation(updateDriverOptions(useQueryClient(), userId, driverId));
