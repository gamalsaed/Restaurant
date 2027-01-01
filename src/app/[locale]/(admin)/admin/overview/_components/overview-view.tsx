import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { AdminOverview, ReportRange } from "@/shared/_types/admin-report.types";
import { DriversPanel, Panel, ProductsPanel } from "../../reports/_components/report-panels";
import { ReportAlerts, ReportNote } from "../../reports/_components/report-view";
import { OverviewCards } from "./overview-cards";
import { SalesChart } from "./sales-chart";

type OverviewViewProps = {
  overview: AdminOverview;
  today: string;
  // Without it the numbers have no links, the orders page isn't theirs
  canOpenOrders: boolean;
};

export function OverviewView({ overview, today, canOpenOrders }: OverviewViewProps) {
  const { report, incoming } = overview;

  return (
    <div className="flex flex-col gap-4">
      <ReportAlerts report={report} />
      <OverviewCards overview={overview} today={today} />
      <ReportNote report={report} />
      <SalesChart overview={overview} today={today} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <StatusesPanel
          incoming={incoming}
          range={canOpenOrders ? report.ranges[report.period] : undefined}
        />
        <div className="flex min-w-0 flex-col gap-4">
          <ProductsPanel report={report} />
          <DriversPanel report={report} />
        </div>
      </div>
    </div>
  );
}

function StatusesPanel({ incoming, range }: { incoming: AdminOverview["incoming"]; range?: ReportRange }) {
  const t = useTranslations("Admin.Overview.statuses");
  const tReports = useTranslations("Admin.Reports");
  const tStatus = useTranslations("OrderStatus");
  const dates = range && `date=${range.from}${range.from === range.to ? "" : `&endDate=${range.to}`}`;

  return (
    <Panel
      title={t("title")}
      description={t("description")}
      rows={incoming.map(({ status, orders }) => ({
        key: status,
        label: dates ? (
          <Link
            href={`/admin/orders?status=${status}&${dates}`}
            className="underline underline-offset-4 outline-none after:absolute after:inset-0 after:rounded-sm hover:text-primary focus-visible:after:ring-2 focus-visible:after:ring-ring"
          >
            {tStatus(status)}
          </Link>
        ) : (
          tStatus(status)
        ),
        value: tReports("orders", { count: orders }),
      }))}
    />
  );
}
