import { cn } from "cn";
import { useFormatter, useTranslations } from "next-intl";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { AdminOverview } from "@/shared/_types/admin-report.types";
import { useReportFormat } from "../../reports/_hooks/use-report-format";

export function SalesChart({ overview, today }: { overview: AdminOverview; today: string }) {
  const t = useTranslations("Admin.Overview.chart");
  const tReports = useTranslations("Admin.Reports");
  const format = useFormatter();
  const { formatNumber, formatPrice } = useReportFormat();
  const { report, days } = overview;
  const { currency, period } = report;

  // Calendar days without a time, so UTC keeps them as they are
  const formatDay = (date: string, options: { weekday?: "short"; month?: "long" }) =>
    format.dateTime(new Date(date), { timeZone: "UTC", numberingSystem: "latn", day: "numeric", ...options });

  const best = days.reduce((top, day) => (Number(day.sales) > Number(top.sales) ? day : top));
  const max = Number(best.sales);

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{t("title")}</h2>
        </CardTitle>
        <CardDescription className="text-xs">
          {t(period === "day" ? "weekOfDay" : "description")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!report.sales || max === 0 ? (
          <p className="py-2.5 text-muted-foreground">{tReports(report.sales ? "empty" : "notAvailable")}</p>
        ) : (
          <>
            <p className="text-[0.8125rem]">
              {t("best", {
                day: formatDay(best.date, { month: "long" }),
                amount: formatPrice(best.sales, currency),
              })}
            </p>
            {/* Screen readers get the table below, it has every number */}
            <div aria-hidden="true" className="mt-4">
              <div className="flex h-44 items-end gap-0.5 border-b sm:gap-1">
                {days.map(({ date, sales }) => (
                  <div
                    key={date}
                    title={`${formatDay(date, { month: "long" })}: ${date > today ? t("notYet") : formatPrice(sales, currency)}`}
                    className="flex h-full min-w-0 flex-1 items-end justify-center hover:bg-muted"
                  >
                    <div
                      // A small sale next to a big one still shows
                      className={cn("w-full max-w-6 rounded-t-sm bg-burnt-orange", Number(sales) > 0 && "min-h-0.5")}
                      style={{ height: `${(Number(sales) / max) * 100}%` }}
                    />
                  </div>
                ))}
              </div>
              <div className="mt-1.5 flex gap-0.5 text-[0.6875rem] text-muted-foreground sm:gap-1">
                {days.map(({ date }, index) => (
                  <span
                    key={date}
                    className={cn(
                      "flex min-w-0 flex-1 justify-center whitespace-nowrap",
                      period === "day" && date === report.date && "font-bold text-foreground",
                    )}
                  >
                    {/* A month has no room for every number */}
                    {days.length <= 7
                      ? formatDay(date, { weekday: "short" })
                      : index % 5 === 0 && formatDay(date, {})}
                  </span>
                ))}
              </div>
            </div>
            <details className="mt-4">
              <summary className="w-fit cursor-pointer rounded-sm text-[0.8125rem] font-bold outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {t("table")}
              </summary>
              <div className="mt-3">
                <Table aria-label={t("title")}>
                  <TableHeader>
                    <TableRow>
                      <TableHead scope="col">{t("day")}</TableHead>
                      <TableHead scope="col">{t("sales")}</TableHead>
                      <TableHead scope="col">{t("orders")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {days.map(({ date, sales, orders }) => (
                      <TableRow key={date}>
                        <TableHead scope="row" className="text-foreground">
                          {formatDay(date, { month: "long" })}
                        </TableHead>
                        {/* A day that hasn't come yet isn't a day without sales */}
                        <TableCell>{date > today ? t("notYet") : formatPrice(sales, currency)}</TableCell>
                        <TableCell>{date > today ? "—" : formatNumber(orders)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </details>
          </>
        )}
      </CardContent>
    </Card>
  );
}
