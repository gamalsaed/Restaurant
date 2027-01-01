import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { getRestaurantSettings } from "@/features/admin-orders/_services/restaurant-settings.service";
import { can } from "@/lib/permissions";
import { getAdmin } from "../../../_services/admin.service";
import { DriverDetails } from "./_components/driver-details";
import { DriverDetailsSkeleton } from "./_components/driver-details-skeleton";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.Drivers.Details");
  return { title: t("title"), robots: { index: false } };
}

export default function DriverPage({
  params,
}: PageProps<"/[locale]/admin/delivery/[driverId]">) {
  return (
    <div className="px-4 py-6 md:px-6 md:py-7">
      <Suspense
        fallback={
          <div className="flex flex-col gap-5">
            <Skeleton className="h-14 w-60" />
            <DriverDetailsSkeleton />
          </div>
        }
      >
        {params.then(({ driverId }) => (
          <Driver driverId={driverId} />
        ))}
      </Suspense>
    </div>
  );
}

async function Driver({ driverId }: { driverId: string }) {
  const { id, role } = await getAdmin("drivers.manage");
  const { timeZone, currency } = await getRestaurantSettings();
  return (
    <DriverDetails
      key={driverId}
      driverId={driverId}
      userId={id}
      canViewOrders={can(role, "orders.view")}
      canProcess={can(role, "orders.process")}
      timeZone={timeZone}
      currency={currency}
    />
  );
}
