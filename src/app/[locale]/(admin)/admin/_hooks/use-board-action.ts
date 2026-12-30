import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useAdminOrderActions } from "@/features/admin-orders/_hooks/use-admin-order-actions";
import { adminOrderDetailsOptions } from "@/features/admin-orders/_hooks/use-admin-order-details";
import {
  getOrderActionProblem,
  isDriverProblem,
  isDriverResult,
} from "@/features/admin-orders/_utils/admin-order-actions.utils";
import { adminOrdersKeys } from "@/features/admin-orders/_utils/admin-orders-query.utils";
import { getProblemMessage } from "../orders/[orderId]/_utils/order-actions.utils";
import type { BoardActionOptions } from "../_types/operations-board.types";
import { getDropEnd } from "../_utils/board-transitions.utils";

// One dropped card, from checking the order to the server's answer
export function useBoardAction({ userId, drop, orders }: BoardActionOptions) {
  const t = useTranslations("Admin.Orders.Details.Actions");
  const tBoard = useTranslations("Admin.Board.actions");
  const client = useQueryClient();
  const { orderId, action } = drop;

  // Asked again even if it is cached, the order can have changed since
  const details = useQuery({
    ...adminOrderDetailsOptions({ userId, orderId }),
    refetchOnMount: "always",
  });
  const { run, isPending, isOutdated, request, result, error } = useAdminOrderActions({
    userId,
    orderId,
  });
  const [isDismissed, setIsDismissed] = useState(false);
  // The latest delivery when the order was first checked
  const [reviewed, setReviewed] = useState<{ attemptId?: string }>();

  const order = details.data?.data;
  const isChecked = details.isFetchedAfterMount && !details.isFetching && !details.isError;
  if (!reviewed && order && isChecked) {
    setReviewed({ attemptId: order.deliveryAttempts.at(-1)?.id });
  }

  const end = getDropEnd({
    drop,
    orders,
    order,
    reviewed,
    // An old "not found" can still be saved from before, so wait for the new answer
    detailsError:
      details.error?.cause === 404 && !details.isFetchedAfterMount ? null : details.error,
    actionError: error,
    request: request?.action,
    isPending,
    isSaved: result !== undefined,
    isOutdated,
  });

  const problem = error && getOrderActionProblem(error);
  // The order still needs a driver, so the dialog stays open to choose another one
  const isRefused = problem !== null && isDriverProblem(problem);

  function getMessage() {
    if (!problem || !request || isPending) return undefined;
    const name = getProblemMessage({
      problem,
      action: request.action,
      isOutdated,
      // Otherwise the dialog is closing and the toast has the message
      isStillPossible: true,
      isConflict: error?.cause === 409 && !isRefused,
    });
    return t(`problems.${name}`);
  }

  // The same id for the same order, so running this again doesn't add a second message
  const toastId = `board-action-${orderId}`;
  useEffect(() => {
    if (!result) return;
    // Saved, but the card can still be in its old column
    const isBoardOld = client.getQueryState(adminOrdersKeys.board(userId))?.isInvalidated;
    const description = isOutdated || isBoardOld ? t("savedNotRefreshed") : undefined;
    if (isDriverResult(result)) {
      const name = result.deliveryAttempt.driver.name;
      const reassigned = result.action === "REASSIGNED" ? "reassign" : "assign";
      toast.success(t(`dialogs.${reassigned}.done`), {
        id: toastId,
        description: description ?? t(`dialogs.${reassigned}.savedDriver`, { name }),
      });
    } else {
      toast.success(tBoard("accepted", { number: String(result.number) }), {
        id: toastId,
        description,
      });
    }
  }, [result, isOutdated, toastId, client, userId, t, tBoard]);

  useEffect(() => {
    if (!end) return;
    if (end === "noAccess") {
      toast.error(tBoard("noAccess"), { id: toastId });
      return;
    }
    toast.error(end === "left" ? tBoard("left") : t(`problems.${end}`), { id: toastId });
    // Show what the order looks like now
    client.invalidateQueries({ queryKey: adminOrdersKeys.lists(userId) });
  }, [end, toastId, client, userId, t, tBoard]);

  // The buttons are still there while the dialog fades out, they must not send anything then
  const canConfirm = reviewed !== undefined && !end && !result && !isDismissed;

  return {
    // Not before the check. It stays while the dialog closes, so the content doesn't jump
    order: reviewed ? order : undefined,
    isOpen: !isDismissed && !result && !end,
    isPending,
    isOutdated,
    error: getMessage(),
    refusal: (isRefused && !isPending && error) || undefined,
    // The check itself failed or the connection is down, there is nothing to confirm yet
    isCheckFailed: !reviewed && (details.isError || details.isPaused),
    isChecking: details.isFetching,
    check: () => void details.refetch(),
    // A request on its way can't be taken back
    close: () => !isPending && setIsDismissed(true),
    accept: () => {
      if (canConfirm) run({ action: "accept" });
    },
    confirmDriver: (driverId: string) => {
      if (!canConfirm) return;
      if (action === "assign") run({ action, driverId });
      // Not the latest one from a refresh. The server has to refuse if it isn't the same anymore
      else if (action === "reassign" && reviewed?.attemptId) {
        run({ action, driverId, expectedAttemptId: reviewed.attemptId });
      }
    },
  };
}
