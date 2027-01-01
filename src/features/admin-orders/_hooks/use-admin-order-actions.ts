import {
  mutationOptions,
  type QueryClient,
  useIsMutating,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useCallback, useSyncExternalStore } from "react";
import { adminDriversKeys } from "@/features/admin-drivers/_utils/admin-drivers-query.utils";
import { sendOrderAction } from "../_services/admin-orders-client.service";
import type { OrderActionRequest } from "../_types/admin-order-actions.types";
import type { ReplacedDriverResult } from "../_types/admin-order-drivers.types";
import { isDriverAction } from "../_utils/admin-order-actions.utils";
import {
  adminOrdersKeys,
  hideDataOnAccessError,
  replaceDataWithError,
} from "../_utils/admin-orders-query.utils";

type UseAdminOrderActionsOptions = {
  // From the session the server checked
  userId: string;
  // Order.id, not the number people see
  orderId: string;
};

export const adminOrderActionOptions = (
  client: QueryClient,
  { userId, orderId }: UseAdminOrderActionsOptions,
) => {
  const mutationKey = adminOrdersKeys.action(userId, orderId);
  const detailKey = adminOrdersKeys.detail(userId, orderId);

  // Only what is on the screen loads again now. The lists do it when they are opened.
  // This also stops an older request, so it can't bring the old status back
  const refresh = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: detailKey, exact: true }),
      client.invalidateQueries({ queryKey: adminOrdersKeys.lists(userId) }),
    ]);

  // These drivers' counts and deliveries changed, and the list shows the counts
  const refreshDrivers = (driverIds: string[]) => {
    client.invalidateQueries({ queryKey: adminDriversKeys.lists(userId) });
    for (const driverId of driverIds) {
      client.invalidateQueries({ queryKey: adminDriversKeys.detail(userId, driverId) });
      client.invalidateQueries({ queryKey: adminDriversKeys.allHistory(userId, driverId) });
    }
  };

  // What an action leaves old on the drivers' pages
  const refreshAfter = (request: OrderActionRequest, previousDriverId?: string) => {
    if ("driverId" in request) {
      refreshDrivers([request.driverId, ...(previousDriverId ? [previousDriverId] : [])]);
    }
    // These two also change how an older failed attempt ended, and its driver isn't in the request
    if (request.action === "reassign" || request.action === "close-failure") {
      client.invalidateQueries({ queryKey: adminDriversKeys.histories(userId) });
    }
  };

  return mutationOptions({
    mutationKey,
    mutationFn: (request: OrderActionRequest) =>
      hideDataOnAccessError(
        { client, queryKey: mutationKey },
        userId,
        sendOrderAction(orderId, request),
      ),
    // Offline should fail right away. By default it waits, and could change the order much later
    networkMode: "always",
    // The first try could have worked, so only a person may try again
    retry: false,
    // These are awaited, so the action stays pending until the order on the screen is the new one
    onSuccess: async (result, request) => {
      const { action } = request;
      // The driver is busy now for every other order too. The open list is about to go away
      if (isDriverAction(action)) {
        const queryKey = adminOrdersKeys.allDriverOptions(userId);
        client.invalidateQueries({ queryKey, refetchType: "none" });
      }
      const replaced =
        request.action === "replace-driver" ? (result as ReplacedDriverResult) : undefined;
      refreshAfter(request, replaced?.previousDriverId);
      // A trip order moved, so other orders' pages and both trips show something else now
      if (replaced?.transferredOrders) {
        client.invalidateQueries({ queryKey: adminOrdersKeys.details(userId) });
        client.invalidateQueries({ queryKey: adminOrdersKeys.trips(userId) });
      }
      await refresh();
    },
    onError: async (error, request) => {
      const { action } = request;
      // The data was already hidden for these two
      if (error.cause === 401 || error.cause === 403) return;
      // Nothing was changed for these two
      if (error.cause === 400 || error.cause === 415) return;
      // Not awaited, the dialog waits for its own list
      if (isDriverAction(action)) {
        client.invalidateQueries({ queryKey: adminOrdersKeys.allDriverOptions(userId) });
      }
      if (action === "replace-driver") {
        client.invalidateQueries({ queryKey: adminOrdersKeys.trips(userId) });
        // The other orders could have moved too
        if (request.expectedTripAttemptIds) {
          client.invalidateQueries({ queryKey: adminOrdersKeys.details(userId) });
        }
      }
      // With a driver in the request, a 404 can mean the driver. Loading the order will tell
      if (error.cause === 404 && !isDriverAction(action)) {
        const query = client.getQueryCache().find({ queryKey: detailKey, exact: true });
        await query?.cancel({ silent: true });
        if (query) replaceDataWithError(query, error);
        return client.invalidateQueries({ queryKey: adminOrdersKeys.lists(userId) });
      }
      // It could have been saved even without an answer. Which drivers it touched isn't known then
      if (isDriverAction(action) || action === "close-failure") {
        client.invalidateQueries({ queryKey: adminDriversKeys.all(userId) });
      }
      // Look at the order before another try
      await refresh();
    },
  });
};

export function useAdminOrderActions({ userId, orderId }: UseAdminOrderActionsOptions) {
  const client = useQueryClient();
  const { mutate, reset: resetMutation, ...mutation } = useMutation(
    adminOrderActionOptions(client, { userId, orderId }),
  );

  // Counts an action that is still running from before the page was left and opened again
  const isPending = useIsMutating({ mutationKey: adminOrdersKeys.action(userId, orderId) }) > 0;

  // True from the moment an action may have changed the order until its new data arrives.
  // It stays true when that refresh fails, so nobody acts on an old status
  const subscribe = useCallback(
    (onChange: () => void) => client.getQueryCache().subscribe(onChange),
    [client],
  );
  const isOutdated = useSyncExternalStore(
    subscribe,
    () =>
      client.getQueryState(adminOrdersKeys.detail(userId, orderId))?.isInvalidated ?? false,
    () => false,
  );

  // Asks the client and not isPending, which is one render late for a fast double click
  const isRunning = useCallback(
    () => client.isMutating({ mutationKey: adminOrdersKeys.action(userId, orderId) }) > 0,
    [client, userId, orderId],
  );
  const reset = useCallback(() => {
    if (!isRunning()) resetMutation();
  }, [isRunning, resetMutation]);

  function run(request: OrderActionRequest) {
    if (!isRunning() && !isOutdated) mutate(request);
  }

  return {
    run,
    reset,
    isPending,
    isOutdated,
    // What was asked for last, running or done
    request: mutation.variables,
    result: mutation.data,
    error: mutation.error,
  };
}
