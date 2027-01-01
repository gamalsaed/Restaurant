import { ImageInventory } from "./_components/image-inventory";
import { can } from "@/lib/permissions";
import { getAdminZones } from "@/features/admin-settings/_services/admin-zones.service";
import { ZoneEditor } from "./_components/zone-editor";
import { PasswordForm } from "@/shared/components/password-form";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { getRestaurantSettings } from "@/features/admin-orders/_services/restaurant-settings.service";
import { PaymentMethod } from "@/generated/prisma/enums";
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
  const { id, role } = await getAdmin("settings.manage");
  const [defaults, zones] = await Promise.all([getRestaurantSettings(), getAdminZones()]);
  const delivery = {
    zones: zones
      .filter(zone => zone.isActive && zone.hasBoundary)
      .map(({ id, nameAr, nameEn }) => ({ id, nameAr, nameEn })),
    paymentMethods: Object.values(PaymentMethod),
  };

  const t = await getTranslations("Admin.Tools");
  return (
    <>
      <SettingsView userId={id} defaults={defaults} delivery={delivery} />
      <ZoneEditor zones={zones} currency={defaults.currency} />
      {can(role, "home.manage") && can(role, "menu.manage") && <ImageInventory />}
      <details className="mt-5 max-w-xl rounded-xl border bg-card p-5">
        <summary className="cursor-pointer font-bold">{t("password")}</summary>
        <div className="mt-4"><PasswordForm /></div>
      </details>
    </>
  );
}
