"use client";

import { ChevronLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { useQueryStates } from "nuqs";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAdminDriver } from "@/features/admin-drivers/_hooks/use-admin-driver";
import {
  driversUrlParsers,
  getDriversHref,
} from "@/features/admin-drivers/_utils/drivers-filters.utils";
import { Link } from "@/i18n/navigation";
import { ErrorBox } from "@/shared/components/error-box";
import { AccountNotice } from "../../../../_components/account-notice";
import { AccountProblem } from "../../../../_components/account-problem";
import { ltr } from "../../../orders/[orderId]/_components/order-details-header";
import { getDriverCode } from "../../../orders/[orderId]/_utils/driver-dialog.utils";
import type { DriverDetailsProps } from "../_types/driver-details.types";
import { AvailabilityControl } from "./availability-control";
import { DriverAccountCard } from "./driver-account-card";
import { DriverAssignments } from "./driver-assignments";
import { DriverDeliveryHistory } from "./driver-delivery-history";
import { DriverDetailsSkeleton } from "./driver-details-skeleton";
import { DriverPerformance } from "./driver-performance";
import { DriverPersonalInfo } from "./driver-personal-info";
import { DriverTrip } from "./driver-trip";

export function DriverDetails({
  userId,
  driverId,
  canViewOrders,
  canProcess,
  ...settings
}: DriverDetailsProps) {
  const t = useTranslations("Admin.Drivers.Details");
  // The list's page and status, they came along in the URL
  const [url] = useQueryStates(driversUrlParsers);
  const { data, error, isPending, isFetching, refetch } = useAdminDriver(userId, driverId);

  // The driver was there before and now isn't, so what we still have is wrong
  const isGone = error?.cause === 404;
  const driver = isGone ? undefined : data?.data;

  async function reload() {
    const result = await refetch();
    return result.isSuccess ? result.data.data : undefined;
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-2xl leading-9 font-bold wrap-anywhere">
            {driver ? <bdi>{driver.name}</bdi> : t("title")}
          </h1>
          {driver && (
            <p className="text-[13px] leading-5 text-muted-foreground">
              {t.rich("subtitle", { code: getDriverCode(driver.number), ltr })}
            </p>
          )}
        </div>
        <Link href={getDriversHref(url)} className={buttonVariants({ variant: "outline" })}>
          <ChevronLeft aria-hidden="true" />
          {t("backToList")}
        </Link>
      </div>

      {isPending && <DriverDetailsSkeleton />}
      {error && !driver && (
        <AccountProblem
          namespace="Admin.Drivers.Details.Problems"
          status={error.cause}
          onRetry={refetch}
        />
      )}

      {driver && (
        <>
          {error && (
            <div className="flex flex-wrap items-center gap-3">
              <ErrorBox error={t("Problems.refresh")} />
              <Button variant="outline" loading={isFetching} onClick={() => refetch()}>
                {t("Problems.retry")}
              </Button>
            </div>
          )}

          <AccountNotice
            namespace="Admin.Drivers.Details.Notice"
            account={driver}
            {...settings}
          />

          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2.8fr)_minmax(0,1fr)]">
            <Card className="gap-0 p-4 md:p-5">
              <h2 className="sr-only">{t("profile")}</h2>
              <DriverPersonalInfo driver={driver} {...settings} />
              <DriverPerformance driver={driver} />
              <DriverTrip
                userId={userId}
                driver={driver}
                canViewOrders={canViewOrders}
                canProcess={canProcess}
                {...settings}
              />
              <DriverDeliveryHistory userId={userId} driverId={driverId} {...settings} />
              <DriverAssignments driver={driver} {...settings}>
                <AvailabilityControl userId={userId} driver={driver} onReload={reload} />
              </DriverAssignments>
            </Card>
            <DriverAccountCard
              userId={userId}
              driver={driver}
              onReload={reload}
              listHref={getDriversHref(url)}
            />
          </div>
        </>
      )}
    </div>
  );
}
