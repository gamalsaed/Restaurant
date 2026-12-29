import { type FormEvent, useId, useRef, useState } from "react";
import { cn } from "cn";
import { Clock } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { DateFilterProps } from "../_types/orders-filters.types";
import { getToday } from "../_utils/orders-filters.utils";

export function OrdersDateFilter({ date, onChange, timeZone }: DateFilterProps) {
  const t = useTranslations("Admin.Orders.Filters");
  const format = useFormatter();
  const locale = useLocale();
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const today = getToday(timeZone);

  function getLabel() {
    if (!date) return t("allDates");
    const text = format.dateTime(new Date(date), {
      // A date without a time is read as UTC, so write it in UTC too or the day can change
      timeZone: "UTC",
      day: "numeric",
      month: "long",
      year: date.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric",
      numberingSystem: locale === "ar" ? "arab" : "latn",
    });
    return date === today ? t("todayDate", { date: text }) : text;
  }

  function choose(value: string | undefined) {
    onChange(value);
    setOpen(false);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    choose(inputRef.current?.value);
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
          <Clock aria-hidden="true" className="text-muted-foreground" />
        </PopoverTrigger>
        <PopoverContent align="start" aria-labelledby={`${id}-label`} className="gap-3 p-3">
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
              variant={date === today ? "secondary" : "outline"}
              className="min-w-0"
              aria-pressed={date === today}
              onClick={() => choose(today)}
            >
              {t("today")}
            </Button>
          </div>
          {/* A form, because typing a date passes through other dates like the year 0002 */}
          <form onSubmit={handleSubmit} className="space-y-2">
            <Label htmlFor={`${id}-input`}>{t("chooseDate")}</Label>
            <div className="flex gap-2">
              <Input ref={inputRef} id={`${id}-input`} type="date" defaultValue={date} />
              <Button type="submit" className="min-w-0">
                {t("apply")}
              </Button>
            </div>
          </form>
        </PopoverContent>
      </Popover>
    </div>
  );
}
