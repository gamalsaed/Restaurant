import { Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useDeliveryTrip } from "@/features/admin-orders/_hooks/use-delivery-trip";
import { defaultFilters, getOrderHref } from "@/features/admin-orders/_utils/orders-filters.utils";
import { ErrorBox } from "@/shared/components/error-box";
import { DetailRow, OrderSection } from "../../../orders/[orderId]/_components/order-section";
import { TripActionDialog } from "../../../orders/[orderId]/_components/trip-action-dialog";
import { TripOrder } from "../../../orders/[orderId]/_components/trip-order";
import { useOrderFormat } from "../../../orders/[orderId]/_hooks/use-order-format";
import { useTripDialog } from "../../../orders/[orderId]/_hooks/use-trip-dialog";
import type { DriverTripOrdersProps, DriverTripProps } from "../_types/driver-details.types";

// The delivery trip the driver is preparing or out on
export function DriverTrip({
  userId,
  driver,
  canProcess,
  canViewOrders,
  ...settings
}: DriverTripProps) {
  const t = useTranslations("Admin.Drivers.Details.Trip");
  const tDispatch = useTranslations("Admin.Orders.Dispatch");
  const format = useOrderFormat(settings);
  const { dialog, open, setFallback } = useTripDialog();
  const blockerId = useId();

  const trip = driver.openTrip;
  const isPreparing = trip?.status === "PREPARING";
  const blocker = isPreparing ? trip.dispatchBlocker : null;

  return (
    <OrderSection title={t("title")}>
      {/* Always here, so the keyboard has a place to continue from when the buttons are gone */}
      <div ref={setFallback} tabIndex={-1} className="rounded-lg outline-offset-4">
        {!trip ? (
          <p className="text-muted-foreground">{t("none")}</p>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-muted-foreground">{t("status")}</span>
              <Badge variant={isPreparing ? "warning" : "info"} className="h-6 rounded-md px-2">
                {t(isPreparing ? "preparing" : "onTheWay")}
              </Badge>
            </div>
            <dl className="flex flex-col gap-1">
              <DetailRow label={t(isPreparing ? "orders" : "remainingOrders")}>
                {trip.orderCount}
              </DetailRow>
              {isPreparing ? (
                <DetailRow label={t("createdAt")}>{format.dateTime(trip.createdAt)}</DetailRow>
              ) : (
                trip.dispatchedAt && (
                  <DetailRow label={t("dispatchedAt")}>
                    {format.dateTime(trip.dispatchedAt)}
                  </DetailRow>
                )
              )}
            </dl>

            {/* The orders and their money are for staff who may process them */}
            {canProcess && (
              <DriverTripOrders
                userId={userId}
                driver={driver}
                trip={trip}
                canViewOrders={canViewOrders}
                onOpen={open}
                {...settings}
              />
            )}

            {canProcess && isPreparing && (
              <>
                {blocker && (
                  <p id={blockerId} className="text-sm text-warning">
                    {tDispatch(`problems.${blocker}`)}
                  </p>
                )}
                <Button
                  className="self-start"
                  disabled={!!blocker}
                  focusableWhenDisabled
                  aria-describedby={blocker ? blockerId : undefined}
                  onClick={(event) =>
                    open({ type: "go", tripId: trip.id }, event.currentTarget)
                  }
                >
                  <Send aria-hidden="true" className="rtl:-scale-x-100" />
                  {tDispatch("go")}
                </Button>
              </>
            )}
          </div>
        )}
      </div>
      <TripActionDialog userId={userId} dialog={dialog} {...settings} />
    </OrderSection>
  );
}

// The same preview the departure dialog reads, so the money is counted by the server
function DriverTripOrders({
  userId,
  driver,
  trip,
  canViewOrders,
  onOpen,
  ...settings
}: DriverTripOrdersProps) {
  const t = useTranslations("Admin.Drivers.Details.Trip");
  const { price } = useOrderFormat(settings);
  const query = useDeliveryTrip({ userId, tripId: trip.id });
  const preview = query.data?.data;
  const isPreparing = trip.status === "PREPARING";

  return (
    <>
      {query.isError && (
        <div className="flex flex-wrap items-center gap-3">
          <ErrorBox error={t("loadError")} />
          <Button variant="outline" loading={query.isFetching} onClick={() => query.refetch()}>
            {t("retry")}
          </Button>
        </div>
      )}
      {!preview && !query.isError && (
        <>
          <p role="status" className="sr-only">
            {t("loading")}
          </p>
          <Skeleton aria-hidden="true" className="h-19 rounded-lg" />
        </>
      )}

      {preview && (
        <>
          <ul
            aria-label={t("ordersList")}
            tabIndex={0}
            className="flex max-h-96 flex-col gap-2 overflow-y-auto rounded-lg outline-none focus-visible:inset-ring-2 focus-visible:inset-ring-ring"
          >
            {preview.orders.map((order) => (
              <TripOrder
                key={order.attemptId}
                order={order}
                href={canViewOrders ? getOrderHref(order.id, defaultFilters) : undefined}
                {...settings}
              >
                {isPreparing && preview.status === "PREPARING" && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-2 border-destructive text-destructive"
                    aria-label={t("withdrawLabel", { number: String(order.number) })}
                    onClick={(event) =>
                      onOpen(
                        {
                          type: "withdraw",
                          orderId: order.id,
                          orderNumber: order.number,
                          attemptId: order.attemptId,
                          tripId: trip.id,
                          driverId: driver.id,
                          driverName: driver.name,
                          isLastOrder: preview.orderCount === 1,
                        },
                        event.currentTarget,
                      )
                    }
                  >
                    {t("withdraw")}
                  </Button>
                )}
              </TripOrder>
            ))}
          </ul>
          <p className="flex flex-wrap justify-between gap-x-4 border-t border-border pt-3 font-bold">
            <span>{t(isPreparing ? "totalCash" : "remainingCash")}</span>
            <span>{price(preview.totalCashToCollect)}</span>
          </p>
        </>
      )}
    </>
  );
}
