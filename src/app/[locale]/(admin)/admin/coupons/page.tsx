import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { getRestaurantSettings } from "@/features/admin-orders/_services/restaurant-settings.service";
import { getAdmin } from "../../_services/admin.service";
import { CouponsManagement } from "./_components/coupons-management";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.Coupons");
  return { title: t("title"), robots: { index: false } };
}

export default function CouponsPage() {
  return (
    <div className="px-4 py-6 md:px-6 md:py-7">
      <Suspense fallback={<Skeleton className="h-100 rounded-xl" />}>
        <Coupons />
      </Suspense>
    </div>
  );
}

async function Coupons() {
  const { id } = await getAdmin("coupons.manage");
  const settings = await getRestaurantSettings();
  return <CouponsManagement userId={id} {...settings} />;
}
