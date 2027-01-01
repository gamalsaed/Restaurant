import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { getRestaurantSettings } from "@/features/admin-orders/_services/restaurant-settings.service";
import { buildReportPageSchema } from "@/shared/_schemas/admin-report.schema";
import { getAdmin } from "../../../_services/admin.service";
import { getToday } from "../../orders/_utils/orders-filters.utils";
import { ExportPreview } from "../_components/export-preview";

type Props = PageProps<"/[locale]/admin/reports/export">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.Reports.Export");
  return { title: t("title"), robots: { index: false } };
}

export default function ExportReportPage({ searchParams }: Props) {
  return (
    <div className="px-4 py-6 md:px-6 md:py-7">
      <Suspense fallback={<Skeleton className="mx-auto h-104 max-w-xl rounded-xl" />}>
        <ExportReport searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ExportReport({ searchParams }: Pick<Props, "searchParams">) {
  await getAdmin("reports.export");
  const { timeZone } = await getRestaurantSettings();
  return <ExportPreview {...buildReportPageSchema(getToday(timeZone)).parse(await searchParams)} />;
}
