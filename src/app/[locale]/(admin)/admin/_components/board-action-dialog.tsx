import { cn } from "cn";
import { CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useIsDispatching } from "@/features/admin-orders/_hooks/use-delivery-trip";
import { DriverDialog } from "../orders/[orderId]/_components/driver-dialog";
import { useBoardAction } from "../_hooks/use-board-action";
import type { BoardActionDialogProps } from "../_types/operations-board.types";
import { AcceptOrderDialog } from "./accept-order-dialog";

export function BoardActionDialog({
  onClose,
  timeZone,
  currency,
  ...options
}: BoardActionDialogProps) {
  const t = useTranslations("Admin.Board");
  const tActions = useTranslations("Admin.Orders.Details.Actions");
  const board = useBoardAction(options);
  const { userId, drop } = options;
  const isDispatching = useIsDispatching(userId);

  function renderContent() {
    const { order } = board;
    if (!order) {
      return (
        <div className="flex flex-col gap-5">
          <AlertDialogTitle className="flex items-center gap-2.5">
            {board.isCheckFailed ? (
              <CircleAlert aria-hidden="true" className="size-5 shrink-0 text-destructive" />
            ) : (
              <Spinner aria-hidden="true" />
            )}
            {t(board.isCheckFailed ? "actions.checkFailed" : "actions.checking")}
          </AlertDialogTitle>
          <div className="flex flex-wrap gap-3">
            {board.isCheckFailed && (
              <Button loading={board.isChecking} focusableWhenDisabled onClick={board.check}>
                {t("retry")}
              </Button>
            )}
            <AlertDialogCancel>{tActions("back")}</AlertDialogCancel>
          </div>
        </div>
      );
    }

    const shared = {
      order,
      isPending: board.isPending,
      error: board.error,
      isOutdated: board.isOutdated,
      onRefresh: board.check,
      isRefreshing: board.isChecking,
    };
    if (drop.action === "accept") {
      return <AcceptOrderDialog onConfirm={board.accept} {...shared} />;
    }
    return (
      <DriverDialog
        action={drop.action}
        userId={userId}
        onConfirm={board.confirmDriver}
        timeZone={timeZone}
        currency={currency}
        refusal={board.refusal}
        {...shared}
      />
    );
  }

  return (
    <AlertDialog
      open={board.isOpen}
      onOpenChange={(open) => !open && !isDispatching && board.close()}
      onOpenChangeComplete={(open) => !open && onClose()}
    >
      <AlertDialogContent
        className={cn(
          "max-h-[calc(100dvh-2rem)] max-w-[calc(100%-2rem)]! overflow-y-auto p-5 sm:max-w-lg! md:p-6",
          drop.action !== "accept" && "sm:max-w-160!",
        )}
        // Back to the card, in whichever column it is now
        finalFocus={() =>
          document.querySelector<HTMLElement>(`[data-order-id="${CSS.escape(drop.orderId)}"]`) ??
          true
        }
      >
        {renderContent()}
      </AlertDialogContent>
    </AlertDialog>
  );
}
