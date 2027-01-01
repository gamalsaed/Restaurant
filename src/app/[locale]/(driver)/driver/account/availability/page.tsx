import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PageTitle } from "../../../_components/page-title";
import { getDriver } from "../../../_services/driver.service";
import { AvailabilityForm } from "./_components/availability-form";

export default async function AvailabilityPage() {
  const t = await getTranslations("Driver.availability");
  return (
    <>
      <PageTitle title={t("title")} description={t("description")} backHref="/driver/account" />
      <Suspense fallback={<Skeleton className="h-80 w-full" />}>
        <Availability />
      </Suspense>
    </>
  );
}

async function Availability() {
  const { id } = await getDriver();
  return <AvailabilityForm key={id} userId={id} />;
}
