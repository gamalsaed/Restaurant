import { Info, TriangleAlert } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { AdminReport } from "@/shared/_types/admin-report.types";
import { ReportCards } from "./report-cards";
import { ReportPanels } from "./report-panels";

// What the sales can't tell, before anyone reads them
export function ReportAlerts({ report }: { report: AdminReport }) {
  const t = useTranslations("Admin.Reports");

  return (
    <>
      {!report.sales && (
        <Alert variant="info">
          <Info aria-hidden="true" />
          <AlertTitle>{t("noDeliveries.title")}</AlertTitle>
          <AlertDescription>{t("noDeliveries.description")}</AlertDescription>
        </Alert>
      )}
      {report.undatedOrders > 0 && (
        <Alert variant="warning">
          <TriangleAlert aria-hidden="true" />
          <AlertTitle>{t("undated", { count: report.undatedOrders })}</AlertTitle>
        </Alert>
      )}
    </>
  );
}

export function ReportNote({ report }: { report: AdminReport }) {
  const t = useTranslations("Admin.Reports");
  const format = useFormatter();

  return (
    <p className="text-xs text-muted-foreground">
      {t("salesNote")}{" "}
      {t("updatedAt", {
        time: format.dateTime(new Date(report.generatedAt), {
          timeZone: report.timeZone,
          hour: "numeric",
          minute: "2-digit",
          numberingSystem: "latn",
        }),
      })}
    </p>
  );
}

type ReportViewProps = { report: AdminReport; today: string; canOpenOrders: boolean };

export function ReportView({ report, today, canOpenOrders }: ReportViewProps) {
  return (
    <div className="flex flex-col gap-4">
      <ReportAlerts report={report} />
      <ReportCards report={report} today={today} />
      <ReportNote report={report} />
      <ReportPanels report={report} canOpenOrders={canOpenOrders} />
    </div>
  );
}
