import { Truck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import { useDeliveryTrip } from "@/features/admin-orders/_hooks/use-delivery-trip";
import type { AdminDeliveryTrip } from "@/features/admin-orders/_types/admin-delivery-trips.types";
import type { AdminOrderDriver } from "@/features/admin-orders/_types/admin-orders.types";
import { isSameTrip } from "@/features/admin-orders/_utils/delivery-trip.utils";
import { ErrorBox } from "@/shared/components/error-box";
import { useOrderFormat } from "../_hooks/use-order-format";
import type { ReplaceDriverReviewProps } from "../_types/driver-dialog.types";
import { getDriverCode } from "../_utils/driver-dialog.utils";
import { ltr } from "./order-details-header";
import { OrderReasonField } from "./order-reason-field";
import { TripOrder } from "./trip-order";

// What the admin reads before orders move from one driver to another. It takes the driver list's
// place in the same dialog
export function ReplaceDriverReview({
  userId,
  tripId,
  attemptId,
  orderNumber,
  currentDriver,
  newDriver,
  reason,
  reasonProblem,
  onReasonChange,
  onConfirm,
  onBack,
  isPending,
  error,
  isOutdated,
  onRefresh,
  isRefreshing,
  timeZone,
  currency,
}: ReplaceDriverReviewProps) {
  const t = useTranslations("Admin.Orders.Replace");
  const tActions = useTranslations("Admin.Orders.Details.Actions");
  const { price } = useOrderFormat({ timeZone, currency });
  const query = useDeliveryTrip({ userId, tripId });
  // What the admin is reading. A refresh doesn't change it under them
  const [reviewed, setReviewed] = useState<AdminDeliveryTrip>();
  const [isAllChosen, setIsAllChosen] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);

  // The button that opened this is gone
  useEffect(() => titleRef.current?.focus(), []);

  const latest = query.data?.data;
  const isFresh = query.isFetchedAfterMount && !query.isFetching && !query.isError;
  if (!reviewed && latest && isFresh) setReviewed(latest);

  // While it's being saved, the trip changing is this very change
  const isGone =
    !isPending &&
    latest !== undefined &&
    (latest.status !== "ON_THE_WAY" ||
      !latest.orders.some((order) => order.attemptId === attemptId));
  const isChanged =
    !isPending &&
    !isGone &&
    reviewed !== undefined &&
    latest !== undefined &&
    !isSameTrip(reviewed, latest);
  const shown = isGone ? undefined : reviewed;
  const own = shown?.orders.find((order) => order.attemptId === attemptId);
  const hasOthers = (shown?.orders.length ?? 0) > 1;
  const isAll = isAllChosen && hasOthers;
  const moving = isAll ? (shown?.orders ?? []) : own ? [own] : [];
  // Both sums come from the server, no money is added up here
  const cash = isAll ? shown?.totalCashToCollect : own?.cashToCollect;
  const canConfirm =
    moving.length > 0 && isFresh && !isChanged && !isPending && !reasonProblem;
  const mustRefresh = isChanged || query.isError;

  function getMessage() {
    if (error) return error;
    if (isPending) return undefined;
    if (isGone) return t("gone");
    if (query.isError) return t("loadError");
    return isChanged ? t("changed") : undefined;
  }

  // The new list is only confirmed by another click
  async function review() {
    const { data, isError } = await query.refetch();
    if (!isError) setReviewed(data?.data);
  }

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
        <AlertDialogDescription>
          {tActions.rich("orderNumber", { number: String(orderNumber), ltr })}
        </AlertDialogDescription>
      </div>

      <dl className="grid gap-2 rounded-lg bg-background p-2.5 text-xs text-muted-foreground sm:grid-cols-2">
        <DriverName label={t("current")} driver={currentDriver} />
        <DriverName label={t("next")} driver={newDriver} />
      </dl>

      {!reviewed && !isGone && !query.isError && (
        <div aria-hidden="true" className="grid gap-2">
          {[1, 2].map((row) => (
            <Skeleton key={row} className="h-19 rounded-lg" />
          ))}
        </div>
      )}
      <p role="status" className="sr-only">
        {isPending ? tActions("saving") : !reviewed && !query.isError ? t("loading") : ""}
      </p>

      {shown && own && (
        <div className="flex min-w-0 flex-col gap-3">
          {hasOthers && (
            <RadioGroup
              aria-label={t("scope")}
              value={isAll ? "all" : "one"}
              onValueChange={(value) => setIsAllChosen(value === "all")}
              disabled={isPending}
            >
              {(["one", "all"] as const).map((choice) => (
                <label
                  key={choice}
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg bg-background p-3 text-sm font-bold"
                >
                  <RadioGroupItem value={choice} />
                  <span>
                    {choice === "one"
                      ? t.rich("thisOrder", { number: String(orderNumber), ltr })
                      : t("allOrders", { count: shown.orderCount })}
                  </span>
                </label>
              ))}
            </RadioGroup>
          )}
          <p className="text-sm font-bold">{t("moving", { count: moving.length })}</p>
          <ul
            aria-label={t("ordersList")}
            tabIndex={0}
            className="flex max-h-[30dvh] flex-col gap-2 overflow-y-auto rounded-lg outline-none focus-visible:inset-ring-2 focus-visible:inset-ring-ring"
          >
            {moving.map((order) => (
              <TripOrder
                key={order.attemptId}
                order={order}
                timeZone={timeZone}
                currency={currency}
              />
            ))}
          </ul>
          {cash !== undefined && (
            <p className="flex flex-wrap justify-between gap-x-4 border-t border-border pt-3 font-bold">
              <span>{t("cash")}</span>
              <span>{price(cash)}</span>
            </p>
          )}
        </div>
      )}

      <div inert={isPending}>
        <OrderReasonField
          label={tActions("optionalReason")}
          length={reason.trim().length}
          problem={reasonProblem}
          value={reason}
          onChange={(event) => onReasonChange(event.target.value)}
          placeholder={tActions("dialogs.replace-driver.placeholder")}
        />
      </div>

      <Alert variant="info" role="note">
        <Truck aria-hidden="true" />
        <AlertTitle>{t("noteTitle")}</AlertTitle>
        <AlertDescription>{t("note")}</AlertDescription>
      </Alert>

      <ErrorBox error={getMessage()} />

      <div className="flex flex-wrap gap-3">
        {!isGone &&
          (isOutdated && !isPending ? (
            <Button loading={isRefreshing} focusableWhenDisabled onClick={onRefresh}>
              {tActions("check")}
            </Button>
          ) : mustRefresh ? (
            <Button loading={query.isFetching} focusableWhenDisabled onClick={review}>
              {t(isChanged ? "review" : "retry")}
            </Button>
          ) : (
            <Button
              loading={isPending}
              disabled={!canConfirm}
              focusableWhenDisabled
              onClick={() => {
                if (!canConfirm) return;
                onConfirm(isAll ? moving.map((order) => order.attemptId) : undefined);
              }}
            >
              {!isPending && <Truck aria-hidden="true" />}
              {tActions("dialogs.replace-driver.confirm")}
            </Button>
          ))}
        <Button variant="outline" disabled={isPending} onClick={onBack}>
          {t("back")}
        </Button>
        <AlertDialogCancel variant="ghost" disabled={isPending}>
          {t("cancel")}
        </AlertDialogCancel>
      </div>
    </div>
  );
}

function DriverName({ label, driver }: { label: string; driver: AdminOrderDriver }) {
  return (
    <div className="min-w-0">
      <dt>{label}</dt>
      <dd className="text-sm font-bold wrap-anywhere text-foreground">
        <bdi>{driver.name}</bdi> · <span dir="ltr">{getDriverCode(driver.number)}</span>
      </dd>
    </div>
  );
}
