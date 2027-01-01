import { cn } from "cn";
import { CalendarDays } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { type Ref, useState } from "react";
import type { FieldError } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ErrorField } from "@/shared/components/error-field";
import { DayCalendar, getFocusedDay } from "../../../_components/day-calendar";

type CouponDayFieldProps = {
  id: string;
  label: string;
  // "YYYY-MM-DD" at the restaurant, empty until one is chosen
  value: string;
  today: string;
  min?: string;
  disabled: boolean;
  error?: FieldError;
  ref: Ref<HTMLButtonElement>;
  onChange: (date: string) => void;
};

export function CouponDayField({ id, label, value, today, min, disabled, error, ref, onChange }: CouponDayFieldProps) {
  const t = useTranslations("Admin.Coupons");
  const format = useFormatter();
  const [open, setOpen] = useState(false);

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label id={`${id}-label`} htmlFor={id}>
        {label}
      </Label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          ref={ref}
          id={id}
          disabled={disabled}
          // A label alone would hide the chosen date from screen readers
          aria-labelledby={`${id}-label ${id}-value`}
          aria-describedby={error ? `${id}-error` : undefined}
          render={<Button variant="outline" />}
          className={cn("w-full min-w-0 justify-between px-3 font-normal", error ? "border-destructive" : "border-input")}
        >
          <span id={`${id}-value`} className={cn("truncate", !value && "text-muted-foreground")}>
            {value
              ? // A date without a time is read as UTC, so write it in UTC too or the day can change
                format.dateTime(new Date(value), { timeZone: "UTC", dateStyle: "medium", numberingSystem: "latn" })
              : t("chooseDay")}
          </span>
          <CalendarDays aria-hidden="true" className="text-muted-foreground" />
        </PopoverTrigger>
        <PopoverContent align="start" initialFocus={getFocusedDay} aria-labelledby={`${id}-label`} className="w-auto">
          <DayCalendar
            value={value}
            today={today}
            min={min}
            onChange={(date) => {
              onChange(date);
              setOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
      <ErrorField id={`${id}-error`} error={error} />
    </div>
  );
}
