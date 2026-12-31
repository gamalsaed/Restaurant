import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { getRestaurantSettings } from "@/features/admin-orders/_services/restaurant-settings.service";
import { PageTitle } from "../../_components/page-title";
import { getDriver } from "../../_services/driver.service";
import { DeliveryHistory } from "./_components/delivery-history";

export default async function HistoryPage() {
  const t = await getTranslations("Driver.history");
  return (
    <>
      <PageTitle title={t("title")} description={t("description")} backHref="/driver" />
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <History />
      </Suspense>
    </>
  );
}

async function History() {
  const { id } = await getDriver();
  const { timeZone, currency } = await getRestaurantSettings();
  return <DeliveryHistory key={id} userId={id} timeZone={timeZone} currency={currency} />;
}
