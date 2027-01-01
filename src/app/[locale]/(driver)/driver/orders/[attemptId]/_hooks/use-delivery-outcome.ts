import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import type { DeliveryFailureInput, DriverOrders } from "@/shared/_types/driver-orders.types";
import { driverKeys } from "../../../../_hooks/use-driver-queries";
import { sendDelivered, sendFailed } from "../../../../_services/driver-client.service";

// Without a failure it was delivered and paid in full
export function useDeliveryOutcome(userId: string, attemptId: string) {
  const t = useTranslations("Driver.outcome");
  const queryClient = useQueryClient();
  const queryKey = driverKeys.order(userId, attemptId);

  return useMutation({
    // Offline should fail right away. Waiting could send it much later, when it isn't true anymore
    networkMode: "always",
    mutationFn: (failure: DeliveryFailureInput | null) =>
      failure ? sendFailed(attemptId, failure) : sendDelivered(attemptId),
    onSuccess: async (receipt) => {
      // An answer from before the save must not bring the open order back
      await queryClient.cancelQueries({ queryKey: driverKeys.all(userId) });
      queryClient.invalidateQueries({ queryKey: driverKeys.all(userId), refetchType: "none" });
      queryClient.setQueryData(queryKey, receipt);
      // The server saved it, so it leaves the list now. The counts and the money come from the server
      queryClient.setQueryData<DriverOrders>(
        driverKeys.orders(userId),
        (old) => old && { ...old, orders: old.orders.filter((order) => order.attemptId !== attemptId) },
      );
      void queryClient.refetchQueries({ queryKey: driverKeys.orders(userId) });
    },
    onError: ({ cause, message }) => {
      if (cause === 409) {
        toast.error(
          t(message === "DELIVERY_ALREADY_RECORDED" ? "alreadyRecorded" : "attemptChanged"),
        );
      }
      // The answer can get lost after it was saved. Then this shows the receipt instead of the order.
      // Not returned: offline it waits for the network, and the dialog would be stuck with it
      void queryClient.invalidateQueries({ queryKey: driverKeys.all(userId) });
    },
  });
}
