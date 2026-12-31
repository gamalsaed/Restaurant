import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PageTitle } from "../../_components/page-title";
import { getDriver } from "../../_services/driver.service";
import { AccountMenu } from "./_components/account-menu";

export default async function DriverAccountPage() {
  const t = await getTranslations("Driver.account");
  return (
    <>
      <PageTitle title={t("title")} description={t("description")} />
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <Account />
      </Suspense>
    </>
  );
}

async function Account() {
  const { id } = await getDriver();
  return <AccountMenu key={id} userId={id} />;
}
