import { TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useWithdrawAssignment } from "@/features/admin-orders/_hooks/use-delivery-trip";
import { optionalReasonSchema } from "@/features/admin-orders/_schemas/admin-order-actions.schema";
import { getWithdrawalProblem } from "@/features/admin-orders/_utils/delivery-trip.utils";
import { ErrorBox } from "@/shared/components/error-box";
import type { WithdrawAssignmentProps } from "../_types/trip-actions.types";
import { ltr } from "./order-details-header";
import { OrderReasonField } from "./order-reason-field";

const bdi = (chunks: ReactNode) => <bdi>{chunks}</bdi>;

// The inside of the dialog that takes one order out of a trip that hasn't left
export function WithdrawAssignment({ userId, target, onWithdrawn }: WithdrawAssignmentProps) {
  const t = useTranslations("Admin.Orders.Withdraw");
  const tActions = useTranslations("Admin.Orders.Details.Actions");
  const { orderId, orderNumber, attemptId, tripId, driverId, driverName, isLastOrder } = target;
  const [reason, setReason] = useState("");
  const withdrawal = useWithdrawAssignment({
    userId,
    orderId,
    tripId,
    driverId,
    onWithdrawn: (result) => {
      // From the server's answer, not from what the dialog expected
      toast.success(t.rich("done", { number: String(result.orderNumber), ltr }), {
        id: `withdraw-${result.attemptId}`,
        description:
          result.tripStatus === "CANCELLED"
            ? t("tripCancelled")
            : t("remaining", { count: result.remainingOrders }),
      });
      onWithdrawn();
    },
  });
  const { isPending, isSuccess } = withdrawal;
  const problem = withdrawal.error && getWithdrawalProblem(withdrawal.error);
  // After these the order isn't what the admin was looking at, so there is nothing left to confirm
  const isOver = !!problem && problem !== "invalid" && problem !== "failed";
  const reasonProblem = optionalReasonSchema.safeParse(reason).error?.issues[0]?.code;

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div>
        <AlertDialogTitle className="text-xl leading-8 md:text-[22px]">
          {t("title")}
        </AlertDialogTitle>
        <AlertDialogDescription className="wrap-anywhere">
          {t.rich("subject", { number: String(orderNumber), name: driverName, ltr, bdi })}
        </AlertDialogDescription>
      </div>

      <Alert variant="warning" role="note">
        <TriangleAlert aria-hidden="true" />
        <AlertTitle>{t("warning")}</AlertTitle>
        {isLastOrder && <AlertDescription>{t("lastOrder")}</AlertDescription>}
      </Alert>

      {!isOver && (
        <OrderReasonField
          label={tActions("optionalReason")}
          length={reason.trim().length}
          problem={reasonProblem}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder={t("placeholder")}
          // Not disabled, that would throw the focus out of the dialog
          readOnly={isPending}
        />
      )}

      <ErrorBox error={problem ? t(`problems.${problem}`) : undefined} />
      <p role="status" className="sr-only">
        {isPending && t("saving")}
      </p>

      <div className="flex flex-wrap gap-3">
        {!isOver && (
          <Button
            variant="outline"
            className="border-destructive text-destructive"
            loading={isPending}
            disabled={isSuccess || !!reasonProblem}
            focusableWhenDisabled
            onClick={() => {
              if (isSuccess || reasonProblem) return;
              withdrawal.run({ attemptId, reason: reason.trim() });
            }}
          >
            {t("confirm")}
          </Button>
        )}
        <AlertDialogCancel disabled={isPending}>{t(isOver ? "close" : "cancel")}</AlertDialogCancel>
      </div>
    </div>
  );
}
