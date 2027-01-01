import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { Skeleton } from "@/components/ui/skeleton";
import { getRestaurantSettings } from "@/features/admin-orders/_services/restaurant-settings.service";
import { PageTitle } from "../../../_components/page-title";
import { getDriver } from "../../../_services/driver.service";
import { DriverOrder } from "./_components/driver-order";

type Props = PageProps<"/[locale]/driver/orders/[attemptId]">;

export default async function DriverOrderPage({ params }: Props) {
  const t = await getTranslations("Driver.details");
  return (
    <>
      <PageTitle title={t("title")} backHref="/driver" />
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        {params.then(({ attemptId }) => (
          <Order attemptId={attemptId} />
        ))}
      </Suspense>
    </>
  );
}

async function Order({ attemptId }: { attemptId: string }) {
  const { id } = await getDriver();
  const { timeZone, currency } = await getRestaurantSettings();
  return (
    <DriverOrder
      key={attemptId}
      attemptId={attemptId}
      userId={id}
      timeZone={timeZone}
      currency={currency}
    />
  );
}
