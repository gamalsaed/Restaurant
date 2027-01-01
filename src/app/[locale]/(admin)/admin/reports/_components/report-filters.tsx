"use client";

import { cn } from "cn";
import { CalendarDays } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Link, useRouter } from "@/i18n/navigation";
import { firstReportDate } from "@/shared/_schemas/admin-report.schema";
import type { ReportQuery } from "@/shared/_types/admin-report.types";
import { DayCalendar, getFocusedDay } from "../../../_components/day-calendar";
import { getReportSearch } from "../_utils/reports.utils";

// The overview has the same day and periods, on its own page
export function ReportFilters({
  date,
  period,
  today,
  path = "/admin/reports",
}: ReportQuery & { today: string; path?: "/admin/reports" | "/admin/overview" }) {
  const t = useTranslations("Admin.Reports");
  const format = useFormatter();
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);

  function choose(day: string) {
    setIsOpen(false);
    router.push(`${path}${getReportSearch({ date: day, period })}`);
  }

  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex flex-col gap-1.5">
        <Label id="report-date-label" htmlFor="report-date">
          {t("date")}
        </Label>
        <Popover open={isOpen} onOpenChange={setIsOpen}>
          <PopoverTrigger
            id="report-date"
            // A label alone would hide the chosen day from screen readers
            aria-labelledby="report-date-label report-date-value"
            render={<Button variant="outline" />}
            className="w-52 justify-between border-input px-3 font-normal"
          >
            <span id="report-date-value">
              {format.dateTime(new Date(date), {
                timeZone: "UTC",
                day: "numeric",
                month: "long",
                year: "numeric",
                numberingSystem: "latn",
              })}
            </span>
            <CalendarDays aria-hidden="true" className="text-muted-foreground" />
          </PopoverTrigger>
          <PopoverContent align="start" initialFocus={getFocusedDay} aria-labelledby="report-date-label" className="w-auto">
            <DayCalendar value={date} today={today} min={firstReportDate} max={today} onChange={choose} />
          </PopoverContent>
        </Popover>
      </div>
      <nav aria-label={t("period")} className="flex gap-2">
        {(["day", "week", "month"] as const).map((value) => (
          <Link
            key={value}
            href={`${path}${getReportSearch({ date, period: value })}`}
            aria-current={value === period ? "true" : undefined}
            className={cn(
              buttonVariants({ variant: value === period ? "default" : "outline" }),
              "min-w-0",
            )}
          >
            {t(`periods.${value}`)}
          </Link>
        ))}
      </nav>
    </div>
  );
}
