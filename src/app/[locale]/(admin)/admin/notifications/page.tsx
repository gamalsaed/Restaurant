import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { Skeleton } from "@/components/ui/skeleton";
import { NotificationsList } from "@/features/notifications/_components/notifications-list";
import { notificationPermissions } from "@/lib/permissions";
import { getAdmin } from "../../_services/admin.service";

export default async function AdminNotificationsPage() {
  const t = await getTranslations("Notifications");
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5 px-4 py-6 md:px-6 md:py-7">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <Suspense fallback={<Skeleton className="h-48 w-full" />}>
        <AdminFeed />
      </Suspense>
    </div>
  );
}

async function AdminFeed() {
  const { id } = await getAdmin(...notificationPermissions);
  return <NotificationsList key={id} userId={id} audience="admin" />;
}
