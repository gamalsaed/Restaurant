import { useFormatter, useTranslations } from "next-intl";
import type { DriverFormat } from "../_types/driver.types";

// Money and times the way the restaurant writes them
export function useDriverFormat({ timeZone, currency }: DriverFormat) {
  const t = useTranslations("Driver");
  const format = useFormatter();
  const base = { timeZone, numberingSystem: "latn" } as const;

  return {
    price: (value: string) => {
      const amount = Number(value);
      const text = format.number(amount, {
        // 164 stays 164, but 164.5 is 164.50
        minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
        maximumFractionDigits: 2,
        numberingSystem: "latn",
      });
      return t("price", { amount: text, currency });
    },
    time: (date: string) =>
      format.dateTime(new Date(date), { ...base, hour: "numeric", minute: "2-digit" }),
    day: (date: string) =>
      format.dateTime(new Date(date), { ...base, weekday: "long", day: "numeric", month: "long" }),
  };
}
