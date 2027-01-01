import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { NotificationsList } from "@/features/notifications/_components/notifications-list";
import { PageTitle } from "../../_components/page-title";
import { getDriver } from "../../_services/driver.service";

export default async function DriverNotificationsPage() {
  const t = await getTranslations("Driver.notifications");
  return (
    <>
      <PageTitle title={t("title")} description={t("description")} backHref="/driver" />
      <Suspense fallback={<Skeleton className="h-48 w-full" />}>
        <Feed />
      </Suspense>
    </>
  );
}

async function Feed() {
  const { id } = await getDriver();
  return <NotificationsList key={id} userId={id} audience="driver" />;
}
