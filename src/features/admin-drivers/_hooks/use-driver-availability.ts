import { mutationOptions, type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query";
import { hideDataOnAccessError } from "@/features/admin-orders/_utils/admin-orders-query.utils";
import { updateDriverAvailability } from "../_services/admin-drivers-client.service";
import type { UpdateDriverAvailability } from "../_types/admin-drivers.types";
import { refreshDriver } from "../_utils/admin-drivers-query.utils";
import { adminDriverOptions } from "./use-admin-driver";

export const driverAvailabilityOptions = (client: QueryClient, userId: string, driverId: string) => {
  const mutationKey = ["admin", userId, "drivers", "availability", driverId] as const;
  const { queryKey } = adminDriverOptions(userId, driverId);

  return mutationOptions({
    mutationKey,
    mutationFn: (data: UpdateDriverAvailability) =>
      hideDataOnAccessError(
        { client, queryKey: mutationKey },
        userId,
        updateDriverAvailability(driverId, data),
      ),
    // Offline should fail right away, instead of switching later by surprise
    networkMode: "always",
    // The first try could have worked, so only a person may try again
    retry: false,
    onSuccess: async (saved) => {
      // An answer that is still on its way has the old switch
      await client.cancelQueries({ queryKey, exact: true });
      client.setQueryData(queryKey, (old) => old && { ...old, data: { ...old.data, ...saved } });
      refreshDriver(client, userId, driverId);
    },
    onError: ({ cause }) => {
      // The data was already hidden for 401 and 403. Nothing changed for 400 and 415
      if (cause === 401 || cause === 403 || cause === 400 || cause === 415) return;
      // It changed, it's gone, or it may have been saved without an answer
      refreshDriver(client, userId, driverId);
    },
  });
};

export const useDriverAvailability = (userId: string, driverId: string) =>
  useMutation(driverAvailabilityOptions(useQueryClient(), userId, driverId));
