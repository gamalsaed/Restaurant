import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { getRestaurantSettings } from "@/features/admin-orders/_services/restaurant-settings.service";
import { getAdmin } from "../../_services/admin.service";
import { ActivityLog } from "./_components/activity-log";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.Activity");
  return { title: t("title"), robots: { index: false } };
}

export default async function ActivityPage() {
  const t = await getTranslations("Admin.Activity");

  return (
    <div className="px-4 py-6 md:px-6 md:py-7">
      <h1 className="text-2xl leading-9 font-bold">{t("title")}</h1>
      <p className="text-[0.8125rem] leading-5 text-muted-foreground">{t("subtitle")}</p>
      <div className="mt-5">
        <Suspense fallback={<Skeleton className="h-100 rounded-xl" />}>
          <Activity />
        </Suspense>
      </div>
    </div>
  );
}

async function Activity() {
  const { id } = await getAdmin("activity.view");
  const settings = await getRestaurantSettings();
  return <ActivityLog userId={id} {...settings} />;
}
