"use client";

import { useTranslations } from "next-intl";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorBox } from "@/shared/components/error-box";
import { DriverProblem } from "../../../../_components/driver-problem";
import { useDriverOrder } from "../../../../_hooks/use-driver-queries";
import type { DriverPageProps } from "../../../../_types/driver.types";
import { ActiveOrder } from "./active-order";
import { DeliveryReceiptView } from "./delivery-receipt";

export function DriverOrder({ userId, attemptId, ...format }: DriverPageProps & { attemptId: string }) {
  const t = useTranslations("Driver.home");
  const { data, error, refetch } = useDriverOrder(userId, attemptId);

  if (!data) {
    return error ? (
      <DriverProblem error={error} onRetry={() => refetch()} />
    ) : (
      <Skeleton className="h-96 w-full" />
    );
  }

  return (
    <>
      {/* What is on the screen may be old */}
      {error && <ErrorBox error={t("outdated")} />}
      {data.status === "ASSIGNED" ? (
        <ActiveOrder order={data} userId={userId} {...format} />
      ) : (
        <DeliveryReceiptView receipt={data} userId={userId} {...format} />
      )}
    </>
  );
}
