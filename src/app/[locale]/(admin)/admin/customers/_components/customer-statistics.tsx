import { cn } from "cn";
import { LayoutGrid, TriangleAlert, Users } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Skeleton } from "@/components/ui/skeleton";
import type { CustomerStatisticsProps } from "../_types/customers.types";

const red = { icon: "bg-error-surface text-primary", note: "text-primary" };
const green = { icon: "bg-success-surface text-success", note: "text-success" };

export function CustomerStatistics({ statistics, isError, timeZone }: CustomerStatisticsProps) {
  const t = useTranslations("Admin.Customers.Statistics");
  const format = useFormatter();

  // Only worked out once there are numbers, so the server never reads the clock for it
  const today = () =>
    format.dateTime(new Date(), {
      day: "numeric",
      month: "long",
      timeZone,
      numberingSystem: "latn",
    });

  const cards = [
    {
      label: t("total"),
      value: statistics?.totalCustomers,
      note: statistics && t("totalNote", { date: today() }),
      Icon: LayoutGrid,
      color: red,
    },
    {
      label: t("active"),
      value: statistics?.activeCustomers,
      note: t("activeNote"),
      Icon: Users,
      color: green,
    },
    {
      label: t("suspended"),
      value: statistics?.suspendedCustomers,
      note: t("suspendedNote"),
      Icon: TriangleAlert,
      color: red,
    },
  ];

  return (
    <dl aria-label={t("label")} aria-busy={!statistics && !isError} className="grid gap-4 sm:grid-cols-3">
      {cards.map(({ label, value, note, Icon, color }) => (
        <div key={label} className="min-w-0 rounded-xl border bg-card p-4">
          <dt className="flex items-start justify-between gap-3 text-[13px] font-bold text-muted-foreground">
            {label}
            <span
              aria-hidden="true"
              className={cn("flex size-7 shrink-0 items-center justify-center rounded-md", color.icon)}
            >
              <Icon className="size-4" />
            </span>
          </dt>
          <dd className="text-[1.75rem] leading-9 font-bold">
            {value !== undefined ? (
              format.number(value, { minimumIntegerDigits: 2, numberingSystem: "latn" })
            ) : isError ? (
              "—"
            ) : (
              <Skeleton className="my-1 h-7 w-16" />
            )}
          </dd>
          {/* Keeps its height, so the card doesn't grow when the numbers arrive */}
          <dd className={cn("min-h-4 text-xs font-bold", color.note)}>
            {value !== undefined && note}
          </dd>
        </div>
      ))}
    </dl>
  );
}
