import { useFormatter, useTranslations } from "next-intl";
import { getPriceFormat } from "../../_utils/orders-table.utils";
import type { RestaurantFormat } from "../_types/order-details.types";

// Money and dates the way the restaurant and the orders table write them
export function useOrderFormat({ timeZone, currency }: RestaurantFormat) {
  const t = useTranslations("Admin.Orders.Table");
  const format = useFormatter();
  const base = { timeZone, numberingSystem: "latn" } as const;
  const time = { hour: "2-digit", minute: "2-digit", hourCycle: "h23" } as const;

  return {
    price: (value: string | number) => {
      const amount = Number(value);
      return t("price", { amount: format.number(amount, getPriceFormat(amount)), currency });
    },
    time: (date: string) => format.dateTime(new Date(date), { ...base, ...time }),
    day: (date: string) =>
      format.dateTime(new Date(date), { ...base, day: "numeric", month: "long", year: "numeric" }),
    dateTime: (date: string) =>
      format.dateTime(new Date(date), {
        ...base,
        ...time,
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
  };
}
