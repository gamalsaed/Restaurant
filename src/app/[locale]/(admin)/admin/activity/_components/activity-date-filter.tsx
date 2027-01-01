import { useId, useState } from "react";
import { cn } from "cn";
import { CalendarDays } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DayCalendar, getFocusedDay } from "../../../_components/day-calendar";

type ActivityDateFilterProps = {
  label: string;
  // "YYYY-MM-DD" at the restaurant, like the others
  value: string | undefined;
  today: string;
  min?: string;
  max: string;
  onChange: (date: string | null) => void;
};

export function ActivityDateFilter({ label, value, onChange, ...days }: ActivityDateFilterProps) {
  const t = useTranslations("Admin.Activity");
  const format = useFormatter();
  const id = useId();
  const [open, setOpen] = useState(false);

  function choose(date: string | null) {
    onChange(date);
    setOpen(false);
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Label id={`${id}-label`} htmlFor={id}>
        {label}
      </Label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          id={id}
          // A label alone would hide the chosen date from screen readers
          aria-labelledby={`${id}-label ${id}-value`}
          render={<Button variant="outline" />}
          className="w-full min-w-0 justify-between border-input px-3 font-normal"
        >
          <span id={`${id}-value`} className={cn("truncate", !value && "text-muted-foreground")}>
            {value
              ? // A date without a time is read as UTC, so write it in UTC too or the day can change
                format.dateTime(new Date(value), { timeZone: "UTC", dateStyle: "medium", numberingSystem: "latn" })
              : t("anyDate")}
          </span>
          <CalendarDays aria-hidden="true" className="text-muted-foreground" />
        </PopoverTrigger>
        <PopoverContent align="start" initialFocus={getFocusedDay} aria-labelledby={`${id}-label`} className="w-auto">
          <Button variant={value ? "outline" : "secondary"} aria-pressed={!value} onClick={() => choose(null)}>
            {t("anyDate")}
          </Button>
          <DayCalendar value={value} {...days} onChange={choose} />
        </PopoverContent>
      </Popover>
    </div>
  );
}
