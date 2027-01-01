import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { getRestaurantSettings } from "@/features/admin-orders/_services/restaurant-settings.service";
import { PaymentMethod } from "@/generated/prisma/enums";
import { boundarySchema } from "@/shared/_schemas/delivery-zone.schema";
import { getActiveDeliveryZones } from "@/shared/_services/delivery-zone.service";
import { getAdmin } from "../../_services/admin.service";
import { SettingsHeader } from "./_components/settings-header";
import { SettingsSkeleton } from "./_components/settings-skeleton";
import { SettingsView } from "./_components/settings-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.Settings");
  return { title: t("title"), robots: { index: false } };
}

export default function SettingsPage() {
  return (
    <div className="px-4 py-6 md:px-6 md:py-7">
      <Suspense
        fallback={
          <div className="flex flex-col gap-5">
            <SettingsHeader />
            <SettingsSkeleton />
          </div>
        }
      >
        <Settings />
      </Suspense>
    </div>
  );
}

async function Settings() {
  const { id } = await getAdmin("settings.manage");
  const [defaults, zones] = await Promise.all([getRestaurantSettings(), getActiveDeliveryZones()]);
  // Only to read. A zone without a usable border covers nothing, so it isn't listed
  const delivery = {
    zones: zones
      .filter(({ boundary }) => boundarySchema.safeParse(boundary).success)
      .map(({ id, nameAr, nameEn }) => ({ id, nameAr, nameEn })),
    paymentMethods: Object.values(PaymentMethod),
  };

  return <SettingsView userId={id} defaults={defaults} delivery={delivery} />;
}
