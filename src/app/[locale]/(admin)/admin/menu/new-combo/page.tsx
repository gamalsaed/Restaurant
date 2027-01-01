import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { getRestaurantSettings } from "@/features/admin-orders/_services/restaurant-settings.service";
import { getCombosCategory } from "@/shared/_services/admin-categories.service";
import { getAdmin } from "../../../_services/admin.service";
import { ProductEditor } from "../_components/product-editor";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.Products.Combo");
  return { title: t("newTitle"), robots: { index: false } };
}

export default function NewComboPage() {
  return (
    <div className="px-4 py-6 md:px-6 md:py-7">
      <Suspense fallback={<Skeleton className="h-120 rounded-xl" />}>
        <NewCombo />
      </Suspense>
    </div>
  );
}

async function NewCombo() {
  const { id } = await getAdmin("menu.manage");
  const { currency } = await getRestaurantSettings();
  return <ProductEditor userId={id} currency={currency} combosCategory={await getCombosCategory()} isCombo />;
}
