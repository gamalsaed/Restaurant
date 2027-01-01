import { cn } from "cn";
import { Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useTripDialog } from "../_hooks/use-trip-dialog";
import type { OrderTripProps } from "../_types/trip-actions.types";
import { getDriverCode } from "../_utils/driver-dialog.utils";
import { DetailRow } from "./order-section";
import { TripActionDialog } from "./trip-action-dialog";

// An order that waits with its driver until their trip leaves
export function OrderTrip({ userId, order, canProcess, timeZone, currency }: OrderTripProps) {
  const t = useTranslations("Admin.Orders.Trip");
  const tDispatch = useTranslations("Admin.Orders.Dispatch");
  const { dialog, open, setFallback } = useTripDialog();
  const blockerId = useId();

  const { activeDelivery } = order;
  const trip = activeDelivery?.trip;
  const driver = order.deliveryAttempts.find(({ id }) => id === activeDelivery?.attemptId)?.driver;
  const waiting =
    order.status === "IN_PROGRESS" && trip?.status === "PREPARING" && activeDelivery && driver
      ? { trip, activeDelivery, driver }
      : null;
  const blocker = waiting?.trip.dispatchBlocker;

  return (
    <>
      {/* Always here, so the keyboard has a place to continue from when the buttons are gone */}
      <div
        ref={setFallback}
        tabIndex={-1}
        className={cn("rounded-lg outline-offset-4", waiting && "mt-3.5")}
      >
        {waiting && (
          <section aria-label={t("title")} className="flex flex-col gap-3 rounded-lg bg-background p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="min-w-0 font-bold wrap-anywhere">
                <bdi>{waiting.driver.name}</bdi>{" "}
                <span dir="ltr" className="font-normal text-muted-foreground">
                  {getDriverCode(waiting.driver.number)}
                </span>
              </p>
              <Badge variant="warning">{t("waiting")}</Badge>
            </div>
            <dl className="flex flex-col gap-1">
              {waiting.driver.phone && (
                <DetailRow label={t("phone")}>
                  <bdi dir="ltr">{waiting.driver.phone}</bdi>
                </DetailRow>
              )}
              <DetailRow label={t("orderCount")}>{waiting.trip.orderCount}</DetailRow>
            </dl>

            {canProcess && (
              <>
                {blocker && (
                  <p id={blockerId} className="text-sm text-warning">
                    {tDispatch(`problems.${blocker}`)}
                  </p>
                )}
                <div className="flex flex-wrap gap-3">
                  <Button
                    disabled={!!blocker}
                    focusableWhenDisabled
                    aria-describedby={blocker ? blockerId : undefined}
                    onClick={(event) =>
                      open({ type: "go", tripId: waiting.trip.id }, event.currentTarget)
                    }
                  >
                    <Send aria-hidden="true" className="rtl:-scale-x-100" />
                    {tDispatch("go")}
                  </Button>
                  <Button
                    variant="outline"
                    className="border-destructive text-destructive"
                    onClick={(event) =>
                      open(
                        {
                          type: "withdraw",
                          orderId: order.id,
                          orderNumber: order.number,
                          attemptId: waiting.activeDelivery.attemptId,
                          tripId: waiting.trip.id,
                          driverId: waiting.activeDelivery.driverId,
                          driverName: waiting.driver.name,
                          isLastOrder: waiting.trip.orderCount === 1,
                        },
                        event.currentTarget,
                      )
                    }
                  >
                    {t("withdraw")}
                  </Button>
                </div>
              </>
            )}
          </section>
        )}
      </div>
      <TripActionDialog userId={userId} dialog={dialog} timeZone={timeZone} currency={currency} />
    </>
  );
}
