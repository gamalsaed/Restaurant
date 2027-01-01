import {
  mutationOptions,
  type QueryClient,
  queryOptions,
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { adminDriversKeys } from "@/features/admin-drivers/_utils/admin-drivers-query.utils";
import {
  fetchDeliveryTrip,
  sendDispatch,
  sendWithdrawal,
} from "../_services/admin-orders-client.service";
import type {
  AdminDeliveryTrip,
  DispatchedTrip,
  WithdrawnAssignment,
} from "../_types/admin-delivery-trips.types";
import { adminOrdersKeys, hideDataOnAccessError, shouldRetry } from "../_utils/admin-orders-query.utils";

type UseDeliveryTripOptions = {
  // From the session the server checked
  userId: string;
  tripId: string;
};

type UseDispatchTripOptions = UseDeliveryTripOptions & {
  // Runs even when the component is gone by then
  onDispatched: (trip: DispatchedTrip) => void;
};

type UseWithdrawAssignmentOptions = UseDeliveryTripOptions & {
  orderId: string;
  driverId: string;
  // Runs even when the component is gone by then
  onWithdrawn: (result: WithdrawnAssignment) => void;
};

// Only what a change to one trip touches. Nothing waits for it, the screens update as the answers come
function refreshTrip(
  client: QueryClient,
  { userId, tripId, driverId }: UseDeliveryTripOptions & { driverId: string },
) {
  const invalidate = (queryKey: readonly unknown[]) =>
    void client.invalidateQueries({ queryKey });
  invalidate(adminOrdersKeys.trip(userId, tripId));
  invalidate(adminOrdersKeys.allDriverOptions(userId));
  invalidate(adminOrdersKeys.lists(userId));
  // The trip's other orders show how many are in it, and we may not know which they are
  invalidate(adminOrdersKeys.details(userId));
  invalidate(adminDriversKeys.lists(userId));
  invalidate(adminDriversKeys.detail(userId, driverId));
  invalidate(adminDriversKeys.allHistory(userId, driverId));
}

export const deliveryTripOptions = ({ userId, tripId }: UseDeliveryTripOptions) =>
  queryOptions({
    queryKey: adminOrdersKeys.trip(userId, tripId),
    queryFn: (context) =>
      hideDataOnAccessError(context, userId, fetchDeliveryTrip(tripId, context.signal)),
    // The admin confirms what they read, so every opening asks again and nothing is kept after
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: "always",
    // Offline should show the error, not wait
    networkMode: "always",
    retry: shouldRetry,
  });

export const dispatchTripOptions = (
  client: QueryClient,
  { userId, tripId, onDispatched }: UseDispatchTripOptions,
) => {
  const mutationKey = adminOrdersKeys.dispatch(userId, tripId);

  return mutationOptions({
    mutationKey,
    // The trip the admin reviewed, its attempts are what gets sent
    mutationFn: (reviewed: AdminDeliveryTrip) =>
      hideDataOnAccessError(
        { client, queryKey: mutationKey },
        userId,
        sendDispatch(
          tripId,
          reviewed.orders.map(({ attemptId }) => attemptId),
        ),
      ),
    // Offline should fail right away. By default it waits, and could send the trip much later
    networkMode: "always",
    // The first try could have worked, so only a person may try again
    retry: false,
    onSuccess: (trip) => {
      refreshTrip(client, { userId, tripId, driverId: trip.driverId });
      onDispatched(trip);
    },
    onError: (error, reviewed) => {
      // The data was already hidden for these two
      if (error.cause === 401 || error.cause === 403) return;
      refreshTrip(client, { userId, tripId, driverId: reviewed.driver.id });
    },
  });
};

export function useDeliveryTrip(options: UseDeliveryTripOptions) {
  return useQuery(deliveryTripOptions(options));
}

export function useDispatchTrip(options: UseDispatchTripOptions) {
  const client = useQueryClient();
  const { mutate, reset, ...mutation } = useMutation(dispatchTripOptions(client, options));
  const { userId, tripId } = options;
  const mutationKey = adminOrdersKeys.dispatch(userId, tripId);
  const isPending = useIsMutating({ mutationKey }) > 0;

  function run(reviewed: AdminDeliveryTrip) {
    // Asks the client and not isPending, which is one render late for a fast double click
    if (client.isMutating({ mutationKey }) === 0) mutate(reviewed);
  }

  return { run, reset, isPending, isSuccess: mutation.isSuccess, error: mutation.error };
}

// The dialog around a dispatch shouldn't close while one is on its way
export function useIsDispatching(userId: string) {
  return useIsMutating({ mutationKey: adminOrdersKeys.dispatches(userId) }) > 0;
}

export const withdrawAssignmentOptions = (
  client: QueryClient,
  { userId, tripId, orderId, driverId, onWithdrawn }: UseWithdrawAssignmentOptions,
) => {
  const mutationKey = adminOrdersKeys.withdraw(userId, orderId);
  const refresh = () => refreshTrip(client, { userId, tripId, driverId });

  return mutationOptions({
    mutationKey,
    mutationFn: ({ attemptId, reason }: { attemptId: string; reason: string }) =>
      hideDataOnAccessError(
        { client, queryKey: mutationKey },
        userId,
        sendWithdrawal(orderId, { expectedAttemptId: attemptId, expectedTripId: tripId, reason }),
      ),
    // The same as dispatching: fail right away when offline, and only a person tries again
    networkMode: "always",
    retry: false,
    onSuccess: (result) => {
      refresh();
      onWithdrawn(result);
    },
    onError: (error) => {
      if (error.cause === 401 || error.cause === 403) return;
      refresh();
    },
  });
};

export function useWithdrawAssignment(options: UseWithdrawAssignmentOptions) {
  const client = useQueryClient();
  const { mutate, ...mutation } = useMutation(withdrawAssignmentOptions(client, options));
  const mutationKey = adminOrdersKeys.withdraw(options.userId, options.orderId);
  const isPending = useIsMutating({ mutationKey }) > 0;

  function run(input: { attemptId: string; reason: string }) {
    if (client.isMutating({ mutationKey }) === 0) mutate(input);
  }

  return { run, isPending, isSuccess: mutation.isSuccess, error: mutation.error };
}

export function useIsWithdrawing(userId: string) {
  return useIsMutating({ mutationKey: adminOrdersKeys.withdrawals(userId) }) > 0;
}
