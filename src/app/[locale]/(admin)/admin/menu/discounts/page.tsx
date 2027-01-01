import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { getRestaurantSettings } from "@/features/admin-orders/_services/restaurant-settings.service";
import { getAdmin } from "../../../_services/admin.service";
import { DiscountPicker } from "../_components/discount-picker";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.Products.Discount");
  return { title: t("pageTitle"), robots: { index: false } };
}

export default function DiscountsPage() {
  return (
    <div className="px-4 py-6 md:px-6 md:py-7">
      <Suspense fallback={<Skeleton className="h-120 rounded-xl" />}>
        <Discounts />
      </Suspense>
    </div>
  );
}

async function Discounts() {
  const { id } = await getAdmin("menu.manage");
  const { currency } = await getRestaurantSettings();
  return <DiscountPicker userId={id} currency={currency} />;
}
