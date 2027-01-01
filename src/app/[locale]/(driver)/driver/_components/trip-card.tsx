import { Clock, Truck } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import type { DriverCurrentTrip } from "@/shared/_types/driver-orders.types";
import { useDriverFormat } from "../../_hooks/use-driver-format";
import type { DriverFormat } from "../../_types/driver.types";

// The trip as the server counted it. The driver can't send or change it from here
export function TripCard({ trip, ...settings }: DriverFormat & { trip: DriverCurrentTrip }) {
  const t = useTranslations("Driver.home.trip");
  const format = useDriverFormat(settings);
  const isPreparing = trip.status === "PREPARING";

  const counts = [
    { label: "total", value: trip.orderCount, className: "" },
    { label: "remaining", value: trip.remaining, className: "text-primary" },
    { label: "delivered", value: trip.delivered, className: "text-success" },
    { label: "failed", value: trip.failed, className: "text-warning" },
  ] as const;

  return (
    <section aria-labelledby="trip-title">
      <Card className="gap-3.5 px-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="trip-title" className="text-lg font-bold">
            {t("title")}
          </h2>
          <Badge variant={isPreparing ? "warning" : "info"}>
            {isPreparing ? <Clock aria-hidden="true" /> : <Truck aria-hidden="true" />}
            {t(isPreparing ? "waiting" : "onTheWay")}
          </Badge>
        </div>

        {isPreparing ? (
          <p className="text-muted-foreground">{t("preparing", { count: trip.remaining })}</p>
        ) : (
          <>
            {trip.dispatchedAt && (
              <p className="flex flex-wrap justify-between gap-x-3">
                <span className="text-muted-foreground">{t("dispatchedAt")}</span>
                <span className="font-bold">{format.time(trip.dispatchedAt)}</span>
              </p>
            )}
            <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {counts.map(({ label, value, className }) => (
                <div
                  key={label}
                  className="flex flex-col-reverse items-center rounded-lg bg-background px-2 py-2.5 text-center"
                >
                  <dt className="text-xs text-muted-foreground">{t(label)}</dt>
                  <dd className={`text-xl font-bold ${className}`}>{value}</dd>
                </div>
              ))}
            </dl>
            {trip.remainingCash !== null && (
              <>
                <Separator />
                <dl className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <dt className="text-muted-foreground">{t("remainingCash")}</dt>
                  <dd className="text-xl font-bold text-primary">
                    {format.price(trip.remainingCash)}
                  </dd>
                </dl>
              </>
            )}
          </>
        )}
      </Card>
    </section>
  );
}
