import { can } from "@/lib/permissions";
import type { Metadata } from "next";
import { Suspense } from "react";
import { LayoutGrid } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getRestaurantSettings } from "@/features/admin-orders/_services/restaurant-settings.service";
import { Link } from "@/i18n/navigation";
import { getAdmin } from "../../_services/admin.service";
import { OrdersManagement } from "./_components/orders-management";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.Orders");
  return { title: t("title"), robots: { index: false } };
}

export default async function OrdersPage() {
  const t = await getTranslations("Admin.Orders");
  const board = await getTranslations("Admin.Board");

  return (
    <div className="px-4 py-6 md:px-6 md:py-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl leading-9 font-bold">{t("title")}</h1>
          <p className="text-[13px] leading-5 text-muted-foreground">{t("subtitle")}</p>
        </div>
        <Link href="/admin" className={buttonVariants({ variant: "outline" })}>
          <LayoutGrid aria-hidden="true" />
          {board("name")}
        </Link>
      </div>
      <div className="mt-5">
        <Suspense fallback={<Skeleton className="h-88.5 rounded-xl sm:h-47 xl:h-26.5" />}>
          <Orders />
        </Suspense>
      </div>
    </div>
  );
}

async function Orders() {
  const { id, role } = await getAdmin("orders.view");
  const { timeZone, currency } = await getRestaurantSettings();
  const t = await getTranslations("Admin.Orders.Manual");
  return <>
    {can(role, "orders.process") && <Link className={buttonVariants({ className: "mb-4" })} href="/admin/orders/manual">{t("title")}</Link>}
    <OrdersManagement canExport={can(role, "reports.export")} userId={id} timeZone={timeZone} currency={currency} />
  </>;
}
