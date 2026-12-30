import { cn } from "cn";
import { useFormatter } from "next-intl";
import { Skeleton } from "@/components/ui/skeleton";
import type { StatisticCardsProps } from "../_types/statistic-cards.types";

const tones = {
  red: { icon: "bg-error-surface text-primary", note: "text-primary" },
  green: { icon: "bg-success-surface text-success", note: "text-success" },
  blue: { icon: "bg-info-surface text-info", note: "text-info" },
  gray: { icon: "bg-disabled text-muted-foreground", note: "text-muted-foreground" },
};

export function StatisticCards({ label, cards, isError }: StatisticCardsProps) {
  const format = useFormatter();
  const isBusy = !isError && cards.some(({ value }) => value === undefined);

  return (
    <dl
      aria-label={label}
      aria-busy={isBusy}
      // Four don't fit in one row on a tablet
      className={cn("grid gap-4", cards.length > 3 ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-3")}
    >
      {cards.map(({ label, value, note, Icon, tone }) => (
        <div key={label} className="min-w-0 rounded-xl border bg-card p-4">
          <dt className="flex items-start justify-between gap-3 text-[13px] font-bold text-muted-foreground">
            {label}
            <span
              aria-hidden="true"
              className={cn("flex size-7 shrink-0 items-center justify-center rounded-md", tones[tone].icon)}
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
          <dd className={cn("min-h-4 text-xs font-bold", tones[tone].note)}>
            {value !== undefined && note}
          </dd>
        </div>
      ))}
    </dl>
  );
}
