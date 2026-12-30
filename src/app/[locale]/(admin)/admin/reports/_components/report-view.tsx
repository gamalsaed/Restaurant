import { Info, TriangleAlert } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { AdminReport } from "@/shared/_types/admin-report.types";
import { ReportCards } from "./report-cards";
import { ReportPanels } from "./report-panels";

export function ReportView({ report, today }: { report: AdminReport; today: string }) {
  const t = useTranslations("Admin.Reports");
  const format = useFormatter();

  return (
    <div className="flex flex-col gap-4">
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
      <ReportCards report={report} today={today} />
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
      <ReportPanels report={report} />
    </div>
  );
}
