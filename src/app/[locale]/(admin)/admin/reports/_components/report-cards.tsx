import { Banknote } from "lucide-react";
import { useTranslations } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { AdminReport } from "@/shared/_types/admin-report.types";
import { useReportFormat } from "../_hooks/use-report-format";

export function ReportCards({ report, today }: { report: AdminReport; today: string }) {
  const t = useTranslations("Admin.Reports");
  const { formatAmount, formatPrice, formatRange } = useReportFormat();
  const { sales, discounts, ranges, currency } = report;

  return (
    <div className="grid gap-4 md:grid-cols-3">
      {(["day", "week", "month"] as const).map((period) => {
        const range = ranges[period];
        const isCurrent = range.from <= today && today <= range.to;
        return (
          <Card key={period}>
            <CardHeader className="flex items-center justify-between gap-3">
              <CardTitle className="text-sm">
                {/* "Today's sales" would be wrong for an older day */}
                <h2>
                  {isCurrent
                    ? t(`cards.${period}`)
                    : t(`cards.${period}Of`, { range: formatRange(period, range) })}
                </h2>
              </CardTitle>
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-success-surface text-success">
                <Banknote aria-hidden="true" className="size-4.5" />
              </span>
            </CardHeader>
            <CardContent>
              {sales ? (
                <>
                  <p className="text-3xl leading-10 font-bold break-words">
                    <bdi>{formatAmount(sales[period])}</bdi>
                  </p>
                  <p className="text-[0.8125rem] font-bold text-primary">
                    {t("cards.caption", { currency })}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t("cards.discounts", { amount: formatPrice(discounts?.[period] ?? "0", currency) })}
                  </p>
                </>
              ) : (
                <p className="text-xl leading-10 font-bold text-muted-foreground">{t("notAvailable")}</p>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
