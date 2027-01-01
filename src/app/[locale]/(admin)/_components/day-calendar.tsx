"use client";

import { useLocale } from "next-intl";
import { arEG, enUS } from "react-day-picker/locale";
import { Calendar } from "@/components/ui/calendar";

type DayCalendarProps = {
  value?: string;
  today: string;
  min?: string;
  max?: string;
  numerals?: "latn" | "arab";
  onChange: (date: string) => void;
};

// The calendar works with local dates and the app with days like "2026-06-24"
const toDate = (day: string) => new Date(`${day}T00:00`);
// Swedish writes a date the same way
const toDay = (date: Date) => date.toLocaleDateString("sv-SE");

// For the popover's initialFocus: it opens on the chosen day, so the arrow keys work at once.
// Only that day can be reached with Tab
export const getFocusedDay = () =>
  document.querySelector<HTMLElement>('[data-slot="calendar"] td button[tabindex="0"]');

export function DayCalendar({ value, today, min, max, numerals = "latn", onChange }: DayCalendarProps) {
  const locale = useLocale();

  return (
    <Calendar
      mode="single"
      required
      selected={value ? toDate(value) : undefined}
      onSelect={(date) => onChange(toDay(date))}
      // A form gives "" until a day is chosen, and ?? would keep that and make an invalid date
      defaultMonth={toDate(value || today)}
      // Today at the restaurant, the browser can be on another day
      today={toDate(today)}
      startMonth={min ? toDate(min) : undefined}
      endMonth={max ? toDate(max) : undefined}
      disabled={[...(min ? [{ before: toDate(min) }] : []), ...(max ? [{ after: toDate(max) }] : [])]}
      locale={locale === "ar" ? arEG : enUS}
      dir={locale === "ar" ? "rtl" : "ltr"}
      weekStartsOn={0}
      numerals={numerals}
      // As big as the other buttons, to be easy to tap
      className="p-0 [--cell-size:--spacing(11)]"
    />
  );
}
