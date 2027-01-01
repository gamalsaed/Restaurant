import { can } from "@/lib/permissions";
import { TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { getRestaurantSettings } from "@/features/admin-orders/_services/restaurant-settings.service";
import { getAdmin } from "../../_services/admin.service";
import { CustomersManagement } from "./_components/customers-management";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.Customers");
  return { title: t("title"), robots: { index: false } };
}

export default async function CustomersPage() {
  const t = await getTranslations("Admin.Customers");

  return (
    <div className="flex flex-col gap-4 px-4 py-6 md:px-6 md:py-7">
      <div>
        <h1 className="text-2xl leading-9 font-bold">{t("title")}</h1>
        <p className="text-[0.8125rem] leading-5 text-muted-foreground">{t("subtitle")}</p>
      </div>
      <Suspense fallback={<Skeleton className="h-100 rounded-xl" />}>
        <Customers />
      </Suspense>
      <Alert variant="info" role="note">
        <TriangleAlert aria-hidden="true" />
        <AlertTitle>{t("noticeTitle")}</AlertTitle>
        <AlertDescription>{t("noticeText")}</AlertDescription>
      </Alert>
    </div>
  );
}

async function Customers() {
  const { id, role } = await getAdmin("customers.manage");
  const { timeZone } = await getRestaurantSettings();
  return <CustomersManagement canExport={can(role, "reports.export")} userId={id} timeZone={timeZone} />;
}
