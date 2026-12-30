import { mutationOptions, type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query";
import { hideDataOnAccessError } from "@/features/admin-orders/_utils/admin-orders-query.utils";
import { changeCustomerAccount } from "../_services/admin-customers-client.service";
import type {
  AccountChange,
  AdminCustomer,
  ChangedAccount,
} from "../_types/admin-customers.types";
import { adminCustomersKeys } from "../_utils/admin-customers-query.utils";
import { adminCustomerOptions } from "./use-admin-customer";

// What we know about the customer now, without asking again
const applyChange = (
  customer: AdminCustomer,
  { accountStatus, version }: ChangedAccount,
  change: AccountChange,
): AdminCustomer => ({
  ...customer,
  accountStatus,
  version,
  ...(change.action === "suspend" && { suspension: { reason: change.reason, until: null } }),
  ...(change.action === "reactivate" && { suspension: null }),
  ...(change.action === "restore" && { archivedAt: null }),
});

export const accountActionOptions = (client: QueryClient, userId: string, customerId: string) => {
  const mutationKey = ["admin", userId, "customers", "account", customerId] as const;
  const { queryKey } = adminCustomerOptions(userId, customerId);
  const lists = adminCustomersKeys.lists(userId);

  // The profile, every list and its statistics. Orders didn't change
  const refresh = () => {
    void client.invalidateQueries({ queryKey, exact: true });
    void client.invalidateQueries({ queryKey: lists });
  };

  return mutationOptions({
    mutationKey,
    mutationFn: (change: AccountChange) =>
      hideDataOnAccessError(
        { client, queryKey: mutationKey },
        userId,
        changeCustomerAccount(customerId, change),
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
      // The customer moved to another list. An old copy must not show them where they no longer are
      if (change.action === "archive" || change.action === "restore") {
        client.removeQueries({ queryKey: lists });
      }
      // The page is leaving for the list, so it loads the profile again only if it is opened again
      if (change.action === "archive") {
        void client.invalidateQueries({ queryKey, exact: true, refetchType: "none" });
      } else {
        refresh();
      }
    },
    onError: ({ cause }) => {
      // The data was already hidden for 401 and 403. Nothing changed for 400 and 415
      if (cause === 401 || cause === 403 || cause === 400 || cause === 415) return;
      // It changed, it's gone, or it may have been saved without an answer
      refresh();
    },
  });
};

export const useAccountAction = (userId: string, customerId: string) =>
  useMutation(accountActionOptions(useQueryClient(), userId, customerId));
