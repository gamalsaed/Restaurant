import { useId, useState } from "react";
import { cn } from "cn";
import { CalendarDays } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DayCalendar, getFocusedDay } from "../../../_components/day-calendar";
import type { DateFilterProps } from "../_types/orders-filters.types";
import { getToday } from "../_utils/orders-filters.utils";

export function OrdersDateFilter({ date, endDate, onChange, timeZone }: DateFilterProps) {
  const t = useTranslations("Admin.Orders.Filters");
  const format = useFormatter();
  const locale = useLocale();
  const id = useId();
  const [open, setOpen] = useState(false);
  const today = getToday(timeZone);
  const numerals = locale === "ar" ? "arab" : "latn";

  function getLabel() {
    if (!date) return t("allDates");
    if (endDate && endDate !== date) {
      return format.dateTimeRange(new Date(date), new Date(endDate), {
        timeZone: "UTC", day: "numeric", month: "short", year: "numeric", numberingSystem: numerals,
      });
    }
    const text = format.dateTime(new Date(date), {
      // A date without a time is read as UTC, so write it in UTC too or the day can change
      timeZone: "UTC",
      day: "numeric",
      month: "long",
      year: date.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric",
      numberingSystem: numerals,
    });
    return date === today ? t("todayDate", { date: text }) : text;
  }

  function choose(value: string | undefined) {
    onChange(value);
    setOpen(false);
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Label id={`${id}-label`} htmlFor={id}>
        {t("date")}
      </Label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          id={id}
          // A label alone would hide the chosen date from screen readers
          aria-labelledby={`${id}-label ${id}-value`}
          render={<Button variant="outline" />}
          className="w-full min-w-0 justify-between border-input px-3 font-normal"
        >
          <span id={`${id}-value`} className={cn("truncate", !date && "text-muted-foreground")}>
            {getLabel()}
          </span>
          <CalendarDays aria-hidden="true" className="text-muted-foreground" />
        </PopoverTrigger>
        <PopoverContent align="start" initialFocus={getFocusedDay} aria-labelledby={`${id}-label`} className="w-auto">
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant={date ? "outline" : "secondary"}
              className="min-w-0"
              aria-pressed={!date}
              onClick={() => choose(undefined)}
            >
              {t("allDates")}
            </Button>
            <Button
              variant={date === today && !endDate ? "secondary" : "outline"}
              className="min-w-0"
              aria-pressed={date === today && !endDate}
              onClick={() => choose(today)}
            >
              {t("today")}
            </Button>
          </div>
          <DayCalendar value={date} today={today} numerals={numerals} onChange={choose} />
        </PopoverContent>
      </Popover>
    </div>
  );
}
