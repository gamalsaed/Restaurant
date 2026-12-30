import { useFormatter, useTranslations } from "next-intl";
import type { ReportPeriod, ReportRange } from "@/shared/_types/admin-report.types";
import { getPriceFormat } from "../../orders/_utils/orders-table.utils";

export function useReportFormat() {
  const t = useTranslations("Admin.Orders.Table");
  const format = useFormatter();
  const formatAmount = (amount: string) => format.number(Number(amount), getPriceFormat(Number(amount)));

  return {
    formatNumber: (value: number) => format.number(value, { numberingSystem: "latn" }),
    formatAmount,
    formatPrice: (amount: string, currency: string) => t("price", { amount: formatAmount(amount), currency }),
    formatRange: (period: ReportPeriod, { from, to }: ReportRange) => {
      // Calendar days without a time, so UTC keeps them as they are
      const options = { timeZone: "UTC", month: "long", year: "numeric", numberingSystem: "latn" } as const;
      if (period === "month") return format.dateTime(new Date(from), options);
      return format.dateTimeRange(new Date(from), new Date(to), { ...options, day: "numeric" });
    },
  };
}
