import { mutationOptions, type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query";
import type {
  AccountChange,
  ChangedAccount,
} from "@/features/admin-customers/_types/admin-customers.types";
import { hideDataOnAccessError } from "@/features/admin-orders/_utils/admin-orders-query.utils";
import { getDriverAvailability } from "@/features/admin-orders/_utils/driver-availability.utils";
import { changeDriverAccount } from "../_services/admin-drivers-client.service";
import type { AdminDriver } from "../_types/admin-drivers.types";
import { adminDriversKeys, refreshDriver } from "../_utils/admin-drivers-query.utils";
import { adminDriverOptions } from "./use-admin-driver";

// What we know about the driver now, without asking again
const applyChange = (
  driver: AdminDriver,
  { accountStatus, version }: ChangedAccount,
  change: AccountChange,
): AdminDriver => ({
  ...driver,
  accountStatus,
  version,
  availability:
    accountStatus === "ACTIVE"
      ? getDriverAvailability(driver.isAvailable, driver.activeCount)
      : "UNAVAILABLE",
  ...(change.action === "suspend" && { suspension: { reason: change.reason, until: null } }),
  ...(change.action === "reactivate" && { suspension: null }),
  ...(change.action === "restore" && { archivedAt: null }),
});

export const driverAccountOptions = (client: QueryClient, userId: string, driverId: string) => {
  const mutationKey = ["admin", userId, "drivers", "account", driverId] as const;
  const { queryKey } = adminDriverOptions(userId, driverId);

  return mutationOptions({
    mutationKey,
    mutationFn: (change: AccountChange) =>
      hideDataOnAccessError(
        { client, queryKey: mutationKey },
        userId,
        changeDriverAccount(driverId, change),
      ),
    // Offline should fail right away, instead of suspending someone later by surprise
    networkMode: "always",
    // The first try could have worked, so only a person may try again
    retry: false,
    onSuccess: async (saved, change) => {
      // An answer that is still on its way has the old status
      await client.cancelQueries({ queryKey, exact: true });
      client.setQueryData(
        queryKey,
        (old) => old && { ...old, data: applyChange(old.data, saved, change) },
      );
      // The driver moved to another list. An old copy must not show them where they no longer are
      if (change.action === "archive" || change.action === "restore") {
        client.removeQueries({ queryKey: adminDriversKeys.lists(userId) });
      }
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

export const useDriverAccountAction = (userId: string, driverId: string) =>
  useMutation(driverAccountOptions(useQueryClient(), userId, driverId));
