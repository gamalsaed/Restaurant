import { Banknote, CircleCheck, type LucideIcon, Receipt, ShoppingBag } from "lucide-react";
import { useTranslations } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { AdminOverview } from "@/shared/_types/admin-report.types";
import { getPreviousRange } from "@/shared/_utils/admin-report.utils";
import { useReportFormat } from "../../reports/_hooks/use-report-format";
import { compare } from "../_utils/overview.utils";

type Figure = {
  name: "sales" | "incoming" | "delivered" | "average";
  Icon: LucideIcon;
  // Undefined: the system has no such data at all. Null: there is nothing to divide
  value: number | null | undefined;
  previous: number | null | undefined;
  format: (value: number) => string;
};

export function OverviewCards({ overview, today }: { overview: AdminOverview; today: string }) {
  const t = useTranslations("Admin.Overview");
  const { formatNumber, formatPrice, formatRange } = useReportFormat();
  const { report, delivered, previousDelivered, incoming, previousIncoming } = overview;
  const { period, currency } = report;

  const isOngoing = today <= report.ranges[period].to;
  const toNumber = (amount: string | null) => (amount === null ? null : Number(amount));
  const formatMoney = (value: number) => formatPrice(`${value}`, currency);
  const hasSales = report.sales !== null;

  const figures: Figure[] = [
    {
      name: "sales",
      Icon: Banknote,
      value: hasSales ? Number(delivered.sales) : undefined,
      previous: previousDelivered ? Number(previousDelivered.sales) : undefined,
      format: formatMoney,
    },
    {
      name: "incoming",
      Icon: ShoppingBag,
      value: incoming.reduce((sum, { orders }) => sum + orders, 0),
      previous: previousIncoming ?? undefined,
      format: formatNumber,
    },
    {
      name: "delivered",
      Icon: CircleCheck,
      value: hasSales ? delivered.orders : undefined,
      previous: previousDelivered?.orders,
      format: formatNumber,
    },
    {
      name: "average",
      Icon: Receipt,
      value: hasSales ? toNumber(delivered.average) : undefined,
      previous: previousDelivered ? toNumber(previousDelivered.average) : undefined,
      format: formatMoney,
    },
  ];

  return (
    <div>
      <p className="mb-3 text-[0.8125rem] text-muted-foreground">
        {t(isOngoing ? "comparedSoFar" : "compared", {
          range: formatRange(period, report.ranges[period]),
          previous: formatRange(period, getPreviousRange(report)),
        })}
      </p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {figures.map(({ name, Icon, value, previous, format }) => (
          <Card key={name}>
            <CardHeader className="flex items-center justify-between gap-3">
              <CardTitle className="text-sm">
                <h2>{t(`cards.${name}`)}</h2>
              </CardTitle>
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-success-surface text-success">
                <Icon aria-hidden="true" className="size-4.5" />
              </span>
            </CardHeader>
            <CardContent>
              {value === undefined || value === null ? (
                <p className="text-xl leading-10 font-bold text-muted-foreground">
                  {t(value === null ? "noAverage" : "notAvailable")}
                </p>
              ) : (
                <>
                  <p className="text-2xl leading-10 font-bold break-words">
                    <bdi>{format(value)}</bdi>
                  </p>
                  <Comparison value={value} previous={previous} format={format} />
                  {name === "sales" && report.discounts && (
                    <p className="text-xs text-muted-foreground">
                      {t("discounts", { amount: formatMoney(Number(report.discounts[period])) })}
                    </p>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

function Comparison({ value, previous, format }: Pick<Figure, "previous" | "format"> & { value: number }) {
  const t = useTranslations("Admin.Overview.change");
  const { formatNumber } = useReportFormat();
  const { change, percent } = compare(value, previous);

  return (
    <p className="text-[0.8125rem] text-muted-foreground">
      {t(change, { percent: formatNumber(percent), previous: format(previous ?? 0) })}
    </p>
  );
}
