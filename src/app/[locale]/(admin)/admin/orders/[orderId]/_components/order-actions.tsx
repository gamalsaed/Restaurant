import { cn } from "cn";
import { Check, ReceiptText, Truck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { AlertDialog, AlertDialogContent } from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { useAdminOrderActions } from "@/features/admin-orders/_hooks/use-admin-order-actions";
import { useIsDispatching } from "@/features/admin-orders/_hooks/use-delivery-trip";
import type { OrderActionName } from "@/features/admin-orders/_types/admin-order-actions.types";
import type { ReplacedDriverResult } from "@/features/admin-orders/_types/admin-order-drivers.types";
import {
  getOrderActionProblem,
  isDriverAction,
  isDriverProblem,
  isDriverResult,
} from "@/features/admin-orders/_utils/admin-order-actions.utils";
import { Link } from "@/i18n/navigation";
import { ErrorBox } from "@/shared/components/error-box";
import type { OrderActionsProps } from "../_types/order-actions.types";
import { getOrderActions, getProblemMessage, isFinished } from "../_utils/order-actions.utils";
import { DriverDialog } from "./driver-dialog";
import { OrderActionDialog } from "./order-action-dialog";
import { OrderActionSuccess } from "./order-action-success";

export function OrderActions({
  userId,
  order,
  canCancel,
  backHref,
  onRefresh,
  isRefreshing,
  timeZone,
  currency,
}: OrderActionsProps) {
  const t = useTranslations("Admin.Orders.Details.Actions");
  const { run, reset, isPending, isOutdated, request, result, error } = useAdminOrderActions({
    userId,
    orderId: order.id,
  });

  // The action stays while the dialog closes, so its text doesn't vanish during the animation
  const [action, setAction] = useState<Exclude<OrderActionName, "accept">>("reject");
  const [isOpen, setIsOpen] = useState(false);
  const [wasChanged, setWasChanged] = useState(false);
  // The latest delivery when the admin started. A newer one means they looked at something else
  const [reviewedAttemptId, setReviewedAttemptId] = useState<string>();
  const isDispatching = useIsDispatching(userId);
  const boxRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement>(null);

  const actions = getOrderActions(order, canCancel);
  const saved = result && request && request.action !== "accept" ? { result, request } : null;
  const latestAttemptId = order.deliveryAttempts.at(-1)?.id;
  const isStillPossible = (name: OrderActionName) =>
    actions.includes(name) && reviewedAttemptId === latestAttemptId;

  const problem = error && getOrderActionProblem(error);
  // The order still needs a driver, so the dialog stays open to choose another one
  const isRefused = problem !== null && isDriverProblem(problem);
  const isConflict = error?.cause === 409 && !isRefused;

  // Someone else changed the order while the dialog was open, so there is nothing to confirm anymore
  if (isOpen && !isPending && !saved && (!isStillPossible(action) || isConflict)) {
    setIsOpen(false);
    setWasChanged(true);
  }

  // Next.js keeps this page in memory after leaving it. Coming back shouldn't show an old dialog
  useLayoutEffect(
    () => () => {
      setIsOpen(false);
      setWasChanged(false);
      reset();
    },
    [reset],
  );

  // The accept button is gone after it worked, so the keyboard needs a place to continue from
  const isAccepted = result?.action === "ACCEPTED";
  useEffect(() => {
    if (isAccepted && document.activeElement === document.body) boxRef.current?.focus();
  }, [isAccepted]);

  function open(nextAction: typeof action, trigger: HTMLElement) {
    reset();
    setWasChanged(false);
    setReviewedAttemptId(latestAttemptId);
    triggerRef.current = trigger;
    setAction(nextAction);
    setIsOpen(true);
  }

  function confirmDriver(driverId: string, reason?: string, expectedTripAttemptIds?: string[]) {
    if (action === "assign") run({ action, driverId });
    // Not the latest one from a refresh. The server has to refuse if it isn't the same anymore
    else if (action === "reassign" && reviewedAttemptId) {
      run({ action, driverId, expectedAttemptId: reviewedAttemptId });
    } else if (action === "replace-driver" && reviewedAttemptId) {
      run({
        action,
        driverId,
        expectedAttemptId: reviewedAttemptId,
        ...(expectedTripAttemptIds && { expectedTripAttemptIds }),
        ...(reason && { reason }),
      });
    }
  }

  function getMessage() {
    if (!problem || !request) return wasChanged ? t("problems.changed") : undefined;
    const name = getProblemMessage({
      problem,
      action: request.action,
      isOutdated,
      isStillPossible: isStillPossible(request.action),
      isConflict,
    });
    return t(`problems.${name}`);
  }

  const message = isPending ? undefined : getMessage();

  function renderDialog() {
    if (saved) {
      const { request, result } = saved;
      const shared = { result, isOutdated, backHref };
      // A driver change can have a reason too, but its result names the driver
      if ("reason" in request && request.action !== "replace-driver") {
        return <OrderActionSuccess action={request.action} reason={request.reason} {...shared} />;
      }
      const driverName = isDriverResult(result) ? result.deliveryAttempt.driver.name : "";
      // Only a driver change of a trip order says what moved
      const movedCount = (result as ReplacedDriverResult).transferredOrders?.length;
      return (
        <OrderActionSuccess
          action={request.action}
          driverName={driverName}
          movedCount={movedCount}
          {...shared}
        />
      );
    }

    const shared = { order, isPending, error: message, isOutdated, onRefresh, isRefreshing };
    if (isDriverAction(action)) {
      return (
        <DriverDialog
          action={action}
          userId={userId}
          onConfirm={confirmDriver}
          timeZone={timeZone}
          currency={currency}
          refusal={(isRefused && !isPending && error) || undefined}
          {...shared}
        />
      );
    }
    return (
      <OrderActionDialog action={action} onConfirm={(reason) => run({ action, reason })} {...shared} />
    );
  }
  const isMessageOnPage = Boolean(message) && !isOpen;

  // A new status banner can push the message below the screen
  useEffect(() => {
    if (isMessageOnPage) boxRef.current?.scrollIntoView({ block: "nearest" });
  }, [isMessageOnPage]);

  const hasButtons = actions.length > 0 || isFinished(order);
  const isBlocked = isPending || isOutdated;

  return (
    <>
      {/* Always here, so the keyboard has a place to continue from when no button is left */}
      <div
        ref={boxRef}
        tabIndex={-1}
        className={cn(
          "flex flex-col gap-3 rounded-lg outline-offset-4",
          (hasButtons || message) && "mt-3.5",
        )}
      >
        {result && isOutdated && !isPending && !isOpen && (
          <Alert variant="success" role="status">
            <Check aria-hidden="true" />
            <AlertTitle>{t("savedNotRefreshed")}</AlertTitle>
          </Alert>
        )}
        {!isOpen && <ErrorBox error={message} />}

        {hasButtons && (
          <div className="flex flex-wrap gap-3">
            {actions.map((name) =>
              name === "accept" ? (
                <Button
                  key={name}
                  loading={isPending && request?.action === "accept"}
                  disabled={isBlocked}
                  focusableWhenDisabled={isPending}
                  onClick={() => {
                    setWasChanged(false);
                    setReviewedAttemptId(latestAttemptId);
                    run({ action: "accept" });
                  }}
                >
                  {!(isPending && request?.action === "accept") && <Check aria-hidden="true" />}
                  {t("accept")}
                </Button>
              ) : (
                <Button
                  key={name}
                  variant={isDriverAction(name) ? "default" : "outline"}
                  className={cn(!isDriverAction(name) && "border-destructive text-destructive")}
                  disabled={isBlocked}
                  onClick={(event) => open(name, event.currentTarget)}
                >
                  {isDriverAction(name) && <Truck aria-hidden="true" />}
                  {t(`dialogs.${name}.button`)}
                </Button>
              ),
            )}
            {isFinished(order) && (
              <Link href={backHref} className={cn(buttonVariants({ variant: "outline" }))}>
                <ReceiptText aria-hidden="true" />
                {t("viewOrders")}
              </Link>
            )}
          </div>
        )}
      </div>
      <p role="status" className="sr-only">
        {isPending && t("saving")}
      </p>

      <AlertDialog
        open={isOpen}
        // Closing it now would look like the action was stopped
        onOpenChange={(nextOpen) => !nextOpen && !isPending && !isDispatching && setIsOpen(false)}
      >
        <AlertDialogContent
          className={cn(
            "max-h-[calc(100dvh-2rem)] max-w-[calc(100%-2rem)]! overflow-y-auto p-5 sm:max-w-lg! md:p-6",
            isDriverAction(action) && !saved && "sm:max-w-160!",
          )}
          // The button that opened it can be gone by now
          finalFocus={() =>
            triggerRef.current?.isConnected && !triggerRef.current.matches(":disabled")
              ? triggerRef.current
              : boxRef.current
          }
        >
          {renderDialog()}
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
