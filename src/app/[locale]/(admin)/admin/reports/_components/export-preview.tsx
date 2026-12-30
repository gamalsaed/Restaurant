import { cn } from "cn";
import { Info } from "lucide-react";
import { useTranslations } from "next-intl";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import type { ReportQuery } from "@/shared/_types/admin-report.types";
import { getReportRanges } from "@/shared/_utils/admin-report.utils";
import { useReportFormat } from "../_hooks/use-report-format";
import { getReportSearch } from "../_utils/reports.utils";
import { DownloadReportButton } from "./download-report-button";

export function ExportPreview(query: ReportQuery) {
  const t = useTranslations("Admin.Reports.Export");
  const tReports = useTranslations("Admin.Reports");
  const { formatRange } = useReportFormat();
  const { period, date } = query;

  const fields = [
    {
      label: t("period"),
      value: `${tReports(`periods.${period}`)} · ${formatRange(period, getReportRanges(date)[period])}`,
    },
    { label: t("format"), value: "CSV" },
  ];

  return (
    <Card className="mx-auto max-w-xl">
      <CardHeader>
        <CardTitle className="text-xl">
          <h1>{t("title")}</h1>
        </CardTitle>
        <CardDescription>{t("subtitle")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <dl className="flex flex-col gap-3">
          {fields.map(({ label, value }) => (
            <div key={label} className="flex flex-col gap-1.5">
              <dt className="font-bold">{label}</dt>
              <dd className="rounded-lg border border-border bg-background px-3 py-2.5">{value}</dd>
            </div>
          ))}
        </dl>
        <Alert variant="info">
          <Info aria-hidden="true" />
          <AlertTitle>{t("noticeTitle")}</AlertTitle>
          <AlertDescription>{t("noticeDescription")}</AlertDescription>
        </Alert>
        <div className="flex flex-wrap gap-3">
          <DownloadReportButton {...query} />
          <Link href={`/admin/reports${getReportSearch(query)}`} className={cn(buttonVariants({ variant: "outline" }))}>
            {t("back")}
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
