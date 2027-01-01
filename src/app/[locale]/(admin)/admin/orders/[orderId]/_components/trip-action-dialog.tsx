import { AlertDialog, AlertDialogContent } from "@/components/ui/alert-dialog";
import { useIsDispatching, useIsWithdrawing } from "@/features/admin-orders/_hooks/use-delivery-trip";
import type { TripActionDialogProps } from "../_types/trip-actions.types";
import { DispatchTrip } from "./dispatch-trip";
import { WithdrawAssignment } from "./withdraw-assignment";

// Keep it mounted outside the parts that hide after a refresh, or it closes under the admin
export function TripActionDialog({ userId, dialog, timeZone, currency }: TripActionDialogProps) {
  const { action, isOpen, close, finish, getFinalFocus } = dialog;
  const isDispatching = useIsDispatching(userId);
  const isWithdrawing = useIsWithdrawing(userId);

  return (
    <AlertDialog
      open={isOpen}
      // Closing it now would look like the action was stopped
      onOpenChange={(nextOpen) => !nextOpen && !isDispatching && !isWithdrawing && close()}
    >
      <AlertDialogContent
        className="max-h-[calc(100dvh-2rem)] max-w-[calc(100%-2rem)]! overflow-y-auto p-5 sm:max-w-lg! md:p-6"
        finalFocus={getFinalFocus}
      >
        {action?.type === "go" && (
          <DispatchTrip
            key={action.tripId}
            userId={userId}
            tripId={action.tripId}
            attemptId={action.attemptId}
            timeZone={timeZone}
            currency={currency}
            onClose={close}
            onDispatched={finish}
          />
        )}
        {action?.type === "withdraw" && (
          <WithdrawAssignment
            key={action.attemptId}
            userId={userId}
            target={action}
            onWithdrawn={finish}
          />
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}
