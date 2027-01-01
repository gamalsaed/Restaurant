import { useQueryClient } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AlertDialogDescription, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useDeliveryTrip, useDispatchTrip } from "@/features/admin-orders/_hooks/use-delivery-trip";
import type { AdminDeliveryTrip } from "@/features/admin-orders/_types/admin-delivery-trips.types";
import { adminOrdersKeys } from "@/features/admin-orders/_utils/admin-orders-query.utils";
import { getDispatchProblem, isSameTrip } from "@/features/admin-orders/_utils/delivery-trip.utils";
import { ErrorBox } from "@/shared/components/error-box";
import { useOrderFormat } from "../_hooks/use-order-format";
import type { DispatchTripProps } from "../_types/dispatch-trip.types";
import { getDriverCode } from "../_utils/driver-dialog.utils";
import { ltr } from "./order-details-header";
import { TripOrder } from "./trip-order";

const bdi = (chunks: ReactNode) => <bdi>{chunks}</bdi>;

// The inside of the dialog that confirms a trip leaving. It knows nothing about an order or a driver
// list, so other pages can open it with only the trip's id
export function DispatchTrip({
  userId,
  tripId,
  attemptId,
  timeZone,
  currency,
  onClose,
  onDispatched,
}: DispatchTripProps) {
  const t = useTranslations("Admin.Orders.Dispatch");
  const { price } = useOrderFormat({ timeZone, currency });
  const query = useDeliveryTrip({ userId, tripId });
  const dispatch = useDispatchTrip({
    userId,
    tripId,
    onDispatched: (trip) => {
      toast.success(t("done"), {
        id: `dispatch-${tripId}`,
        description: t("doneNote", { count: trip.orders.length }),
      });
      onDispatched();
    },
  });
  // What the admin is reading. A refresh doesn't change it under them
  const [reviewed, setReviewed] = useState<AdminDeliveryTrip>();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const client = useQueryClient();

  // The button that opened this is gone
  useEffect(() => titleRef.current?.focus(), []);

  const latest = query.data?.data;
  const isFresh = query.isFetchedAfterMount && !query.isFetching && !query.isError;
  if (!reviewed && latest && isFresh) setReviewed(latest);

  const failure = dispatch.error && getDispatchProblem(dispatch.error);
  const loadFailure = query.error && getDispatchProblem(query.error);
  // Nothing of the trip may stay on the screen after these
  const gone = [failure, loadFailure].find(
    (problem) => problem === "noAccess" || problem === "missing",
  );
  // Sending it from here also makes it leave, that isn't news
  const hasLeft =
    !gone && !dispatch.isSuccess && latest !== undefined && latest.status !== "PREPARING";
  // The order it was opened from was taken out, so this isn't the trip they meant to send
  const isOrderGone =
    !gone &&
    !hasLeft &&
    attemptId !== undefined &&
    latest !== undefined &&
    !latest.orders.some((order) => order.attemptId === attemptId);
  const isClosed = Boolean(gone) || hasLeft || isOrderGone;
  const isChanged = reviewed !== undefined && latest !== undefined && !isSameTrip(reviewed, latest);
  const needsReview = !isClosed && (Boolean(failure) || isChanged);
  const mustRefresh = needsReview || (!isClosed && query.isError);
  const shown = isClosed ? undefined : reviewed;
  // The server's reason the trip can't leave now
  const blocker = isClosed ? null : latest?.dispatchBlocker;
  const canConfirm =
    !!shown &&
    shown.orderCount > 0 &&
    !blocker &&
    isFresh &&
    !needsReview &&
    !dispatch.isPending &&
    !dispatch.isSuccess;

  // Whatever led here showed this trip as still waiting
  const isOver = hasLeft || isOrderGone || gone === "missing";
  useEffect(() => {
    if (!isOver) return;
    void client.invalidateQueries({ queryKey: adminOrdersKeys.allDriverOptions(userId) });
    void client.invalidateQueries({ queryKey: adminOrdersKeys.lists(userId) });
  }, [isOver, client, userId]);

  function getMessage() {
    if (dispatch.isPending || dispatch.isSuccess) return undefined;
    if (gone) return t(`problems.${gone}`);
    if (hasLeft) return t("problems.TRIP_NOT_PREPARING");
    if (isOrderGone) return t("problems.orderLeft");
    if (failure) return t(`problems.${failure}`);
    if (query.isError) return t("loadError");
    if (isChanged) return t("problems.TRIP_CHANGED");
    return blocker ? t(`problems.${blocker}`) : undefined;
  }

  // The new list is only confirmed by another click
  async function review() {
    const { data, isError } = await query.refetch();
    if (isError) return;
    setReviewed(data?.data);
    dispatch.reset();
  }

  const isLoading = !isClosed && !reviewed && !query.isError;

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div>
        <AlertDialogTitle
          ref={titleRef}
          tabIndex={-1}
          className="text-xl leading-8 outline-none md:text-[22px]"
        >
          {t("title")}
        </AlertDialogTitle>
        <AlertDialogDescription className="wrap-anywhere">
          {shown
            ? t.rich("driver", {
                name: shown.driver.name,
                code: getDriverCode(shown.driver.number),
                bdi,
                ltr,
              })
            : t("description")}
        </AlertDialogDescription>
      </div>

      {isLoading && (
        <div aria-hidden="true" className="grid gap-2">
          {[1, 2].map((row) => (
            <Skeleton key={row} className="h-19 rounded-lg" />
          ))}
        </div>
      )}
      <p role="status" className="sr-only">
        {dispatch.isPending ? t("sending") : isLoading ? t("loading") : ""}
      </p>

      {shown && (
        <div className="flex min-w-0 flex-col gap-3">
          <p className="text-sm font-bold">{t("orders", { count: shown.orderCount })}</p>
          {/* Only the orders scroll, so the total and the buttons stay in sight */}
          <ul
            aria-label={t("ordersList")}
            tabIndex={0}
            className="flex max-h-[40dvh] flex-col gap-2 overflow-y-auto rounded-lg outline-none focus-visible:inset-ring-2 focus-visible:inset-ring-ring"
          >
            {shown.orders.map((order) => (
              <TripOrder key={order.attemptId} order={order} timeZone={timeZone} currency={currency} />
            ))}
          </ul>
          <p className="flex flex-wrap justify-between gap-x-4 border-t border-border pt-3 font-bold">
            <span>{t("totalCash")}</span>
            <span>{price(shown.totalCashToCollect)}</span>
          </p>
        </div>
      )}

      <ErrorBox error={getMessage()} />

      <div className="flex flex-wrap gap-3">
        {!isClosed &&
          (mustRefresh ? (
            <Button loading={query.isFetching} focusableWhenDisabled onClick={review}>
              {t(needsReview ? "review" : "retry")}
            </Button>
          ) : (
            <Button
              loading={dispatch.isPending}
              disabled={!canConfirm}
              focusableWhenDisabled
              onClick={() => {
                if (canConfirm && shown) dispatch.run(shown);
              }}
            >
              {!dispatch.isPending && <Send aria-hidden="true" className="rtl:-scale-x-100" />}
              {t("confirm")}
            </Button>
          ))}
        <Button variant="outline" disabled={dispatch.isPending} onClick={onClose}>
          {t(isClosed ? "close" : "cancel")}
        </Button>
      </div>
    </div>
  );
}
