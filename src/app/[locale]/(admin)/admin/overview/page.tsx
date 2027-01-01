import { PendingOrderAlert } from "../_components/pending-order-alert";
import { OperationsSummary } from "./_components/operations-summary";
import { ChartColumn } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getRestaurantSettings } from "@/features/admin-orders/_services/restaurant-settings.service";
import { Link } from "@/i18n/navigation";
import { can } from "@/lib/permissions";
import { buildReportPageSchema } from "@/shared/_schemas/admin-report.schema";
import { getAdminOverview } from "@/shared/_services/admin-report.service";
import type { ReportQuery } from "@/shared/_types/admin-report.types";
import { getAdmin } from "../../_services/admin.service";
import { getToday } from "../orders/_utils/orders-filters.utils";
import { ReportFilters } from "../reports/_components/report-filters";
import { getReportSearch } from "../reports/_utils/reports.utils";
import { OverviewView } from "./_components/overview-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.Overview");
  return { title: t("title"), robots: { index: false } };
}

export default function OverviewPage({ searchParams }: PageProps<"/[locale]/admin/overview">) {
  return (
    <div className="px-4 py-6 md:px-6 md:py-7">
      <Suspense
        fallback={
          <>
            <Skeleton className="h-14 w-60" />
            <Skeleton className="mt-5 h-17 rounded-lg" />
            <OverviewSkeleton />
          </>
        }
      >
        <Overview searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const OverviewSkeleton = () => (
  <div className="mt-5 flex flex-col gap-4">
    <Skeleton className="h-148 rounded-xl sm:h-72 xl:h-34" />
    <Skeleton className="h-80 rounded-xl" />
    <Skeleton className="h-120 rounded-xl" />
  </div>
);

async function Overview({ searchParams }: Pick<PageProps<"/[locale]/admin/overview">, "searchParams">) {
  const { id, role } = await getAdmin("reports.view");
  const t = await getTranslations("Admin.Overview");
  const settings = await getRestaurantSettings();
  const today = getToday(settings.timeZone);
  const query = buildReportPageSchema(today).parse(await searchParams);
  const search = getReportSearch(query);

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl leading-9 font-bold">{t("title")}</h1>
          <p className="text-[0.8125rem] leading-5 text-muted-foreground">{t("subtitle")}</p>
        </div>
        <Link href={`/admin/reports${search}`} className={buttonVariants({ variant: "outline" })}>
          <ChartColumn aria-hidden="true" />
          {t("fullReport")}
        </Link>
      </div>
      <div className="mt-5">
        <ReportFilters {...query} today={today} path="/admin/overview" />
      </div>
      {can(role, "orders.view") && <div className="mt-4"><PendingOrderAlert userId={id} /></div>}
      {/* A new key shows the skeleton, so old numbers never sit under a new period */}
      <Suspense key={search} fallback={<OverviewSkeleton />}>
        <Figures
          query={query}
          settings={settings}
          today={today}
          canOpenOrders={can(role, "orders.view")}
          canManageDrivers={can(role, "drivers.manage")}
        />
      </Suspense>
    </>
  );
}

async function Figures({
  query,
  settings,
  ...view
}: {
  query: ReportQuery;
  settings: { timeZone: string; currency: string };
  today: string;
  canOpenOrders: boolean;
  canManageDrivers: boolean;
}) {
  const overview = await getAdminOverview(query, settings);
  return (
    <div className="mt-5 flex flex-col gap-4">
      <OperationsSummary overview={overview} canOpenOrders={view.canOpenOrders} canManageDrivers={view.canManageDrivers} />
      <OverviewView overview={overview} {...view} />
    </div>
  );
}
