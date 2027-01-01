import { cn } from "cn";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import type { AdminReport } from "@/shared/_types/admin-report.types";
import { useReportFormat } from "../_hooks/use-report-format";

type Row = { key: string; label: ReactNode; value: ReactNode };

// No rows means the system has no such data at all, an empty list means there was none in this period
export function Panel({
  title,
  description,
  rows,
  children,
}: {
  title: string;
  description: string;
  rows: Row[] | null;
  children?: ReactNode;
}) {
  const t = useTranslations("Admin.Reports");

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
        <CardDescription className="text-xs">{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {rows?.length ? (
          <dl className="divide-y divide-border">
            {rows.map(({ key, label, value }) => (
              <div key={key} className="relative flex items-center justify-between gap-4 py-2.5">
                <dt className="min-w-0 break-words">{label}</dt>
                <dd className="shrink-0 text-end font-bold">{value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="py-2.5 text-muted-foreground">{t(rows ? "empty" : "notAvailable")}</p>
        )}
        {children}
      </CardContent>
    </Card>
  );
}

// The overview shows these two as well
export function ProductsPanel({ report }: { report: AdminReport }) {
  const t = useTranslations("Admin.Reports");
  const isEnglish = useLocale() === "en";

  return (
    <Panel
      title={t("products.title")}
      description={t("products.description")}
      rows={
        report.sales
          ? report.products.map(({ id, nameAr, nameEn, orders }) => ({
              key: id ?? `name:${nameAr}`,
              label: (isEnglish && nameEn) || nameAr,
              value: t("orders", { count: orders }),
            }))
          : null
      }
    />
  );
}

export function DriversPanel({ report: { drivers } }: { report: AdminReport }) {
  const t = useTranslations("Admin.Reports");
  const { formatNumber } = useReportFormat();

  return (
    <Panel
      title={t("drivers.title")}
      description={
        drivers && drivers.total > drivers.list.length
          ? t("drivers.top", { shown: drivers.list.length, total: drivers.total })
          : t("drivers.description")
      }
      rows={
        drivers?.list.map(({ id, name, number, completed, failed }) => ({
          key: id,
          label: t("drivers.name", { name, number }),
          value: (
            <span className="flex flex-wrap justify-end gap-x-3">
              <span className="text-success">
                {t("drivers.completed")} {formatNumber(completed)}
              </span>
              <span className="text-destructive">
                {t("drivers.failed")} {formatNumber(failed)}
              </span>
            </span>
          ),
        })) ?? null
      }
    />
  );
}

type ReportPanelsProps = {
  report: AdminReport;
  // The orders page isn't for everyone who reads reports
  canOpenOrders: boolean;
};

export function ReportPanels({ report, canOpenOrders }: ReportPanelsProps) {
  const t = useTranslations("Admin.Reports");
  const tStatus = useTranslations("OrderStatus");
  const format = useFormatter();
  const { formatPrice } = useReportFormat();
  const { currency, timeZone } = report;

  const hasSales = report.sales !== null;
  const formatOrders = (count: number) => t("orders", { count });

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-4">
        <Panel
          title={t("categories.title")}
          description={t("categories.description")}
          rows={
            hasSales
              ? report.categories.map(({ name, total }) => ({
                  key: name ?? "",
                  label: name ?? t("categories.rest"),
                  value: formatPrice(total, currency),
                }))
              : null
          }
        />
        <ProductsPanel report={report} />
        <Panel
          title={t("recent.title")}
          description={t("recent.description")}
          rows={
            hasSales
              ? report.recentOrders.map(({ number, total, deliveredAt }) => ({
                  key: `${number}`,
                  label: (
                    <>
                      <bdi className="font-bold">#{number}</bdi>
                      <span className="block text-xs text-muted-foreground">
                        {format.dateTime(new Date(deliveredAt), {
                          timeZone,
                          dateStyle: "medium",
                          timeStyle: "short",
                          numberingSystem: "latn",
                        })}
                      </span>
                    </>
                  ),
                  value: formatPrice(total, currency),
                }))
              : null
          }
        >
          {/* No date here: that filter is about when an order was created, not delivered */}
          {canOpenOrders && (
            <Link
              href="/admin/orders?status=DELIVERED"
              className={cn(buttonVariants({ variant: "outline" }), "mt-3 w-full")}
            >
              {t("recent.open")}
            </Link>
          )}
        </Panel>
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        <Panel
          title={t("statuses.title")}
          description={t("statuses.description")}
          rows={report.statuses.map(({ status, orders }) => ({
            key: status,
            label: tStatus(status),
            value: formatOrders(orders),
          }))}
        />
        <Panel
          title={t("failures.title")}
          description={t("failures.description")}
          rows={
            report.failures?.map(({ reason, orders }) => ({
              key: reason,
              label: t(`failures.${reason}`),
              value: formatOrders(orders),
            })) ?? null
          }
        />
        <DriversPanel report={report} />
      </div>
    </div>
  );
}
