import { Download } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getRestaurantSettings } from "@/features/admin-orders/_services/restaurant-settings.service";
import { Link } from "@/i18n/navigation";
import { can } from "@/lib/permissions";
import { buildReportPageSchema } from "@/shared/_schemas/admin-report.schema";
import { getAdminReport } from "@/shared/_services/admin-report.service";
import type { ReportQuery } from "@/shared/_types/admin-report.types";
import { getReportRanges } from "@/shared/_utils/admin-report.utils";
import { getAdmin } from "../../_services/admin.service";
import { getToday } from "../orders/_utils/orders-filters.utils";
import { ReportFilters } from "./_components/report-filters";
import { ReportView } from "./_components/report-view";
import { useReportFormat } from "./_hooks/use-report-format";
import { getReportSearch } from "./_utils/reports.utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.Reports");
  return { title: t("title"), robots: { index: false } };
}

export default function ReportsPage({ searchParams }: PageProps<"/[locale]/admin/reports">) {
  return (
    <div className="px-4 py-6 md:px-6 md:py-7">
      <Suspense
        fallback={
          <>
            <Skeleton className="h-14 w-60" />
            <Skeleton className="mt-5 h-17 rounded-lg" />
            <ReportSkeleton />
          </>
        }
      >
        <Reports searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const ReportSkeleton = () => (
  <div className="mt-5 flex flex-col gap-4">
    <Skeleton className="h-104 rounded-xl md:h-34" />
    <Skeleton className="h-160 rounded-xl" />
  </div>
);

async function Reports({ searchParams }: Pick<PageProps<"/[locale]/admin/reports">, "searchParams">) {
  const { role } = await getAdmin("reports.view");
  const settings = await getRestaurantSettings();
  const today = getToday(settings.timeZone);
  const query = buildReportPageSchema(today).parse(await searchParams);

  return (
    <>
      <ReportHeading query={query} canExport={can(role, "reports.export")} />
      <div className="mt-5">
        <ReportFilters {...query} today={today} />
      </div>
      {/* A new key shows the skeleton, so old numbers never sit under a new period */}
      <Suspense key={getReportSearch(query)} fallback={<ReportSkeleton />}>
        <Report
          query={query}
          settings={settings}
          today={today}
          canOpenOrders={can(role, "orders.view")}
        />
      </Suspense>
    </>
  );
}

async function ReportHeading({ query, canExport }: { query: ReportQuery; canExport: boolean }) {
  const t = await getTranslations("Admin.Reports");

  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl leading-9 font-bold">{t("title")}</h1>
        <ReportSubtitle {...query} />
      </div>
      {canExport && (
        <Link href={`/admin/reports/export${getReportSearch(query)}`} className={buttonVariants()}>
          <Download aria-hidden="true" />
          {t("export")}
        </Link>
      )}
    </div>
  );
}

function ReportSubtitle({ date, period }: ReportQuery) {
  const { formatRange } = useReportFormat();
  return (
    <p className="text-[0.8125rem] leading-5 text-muted-foreground">
      {formatRange(period, getReportRanges(date)[period])}
    </p>
  );
}

async function Report({
  query,
  settings,
  ...view
}: {
  query: ReportQuery;
  settings: { timeZone: string; currency: string };
  today: string;
  canOpenOrders: boolean;
}) {
  return (
    <div className="mt-5">
      <ReportView report={await getAdminReport(query, settings)} {...view} />
    </div>
  );
}
