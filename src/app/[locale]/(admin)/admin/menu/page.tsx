import { cn } from "cn";
import { Folder } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getRestaurantSettings } from "@/features/admin-orders/_services/restaurant-settings.service";
import { Link } from "@/i18n/navigation";
import { getAdmin } from "../../_services/admin.service";
import { AddProductLink } from "./_components/add-product-link";
import { ProductsManagement } from "./_components/products-management";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.Products");
  return { title: t("title"), robots: { index: false } };
}

export default async function MenuPage() {
  const t = await getTranslations("Admin.Products");

  return (
    <div className="px-4 py-6 md:px-6 md:py-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl leading-9 font-bold">{t("title")}</h1>
          <p className="text-[0.8125rem] leading-5 text-muted-foreground">{t("subtitle")}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Suspense fallback={<Skeleton className="h-11 w-full rounded-lg sm:w-110" />}>
            <AddProductLink />
          </Suspense>
          <Link href="/admin/categories" className={cn(buttonVariants({ variant: "outline" }))}>
            <Folder aria-hidden="true" />
            {t("categories")}
          </Link>
        </div>
      </div>
      <div className="mt-5">
        <Suspense fallback={<Skeleton className="h-88.5 rounded-xl" />}>
          <Products />
        </Suspense>
      </div>
    </div>
  );
}

async function Products() {
  const { id } = await getAdmin("menu.manage");
  const { currency } = await getRestaurantSettings();
  return <ProductsManagement userId={id} currency={currency} />;
}
