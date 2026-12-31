import { LayoutGrid, TriangleAlert, Users } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { StatisticCards } from "../../../_components/statistic-cards";
import type { StatisticCard } from "../../../_types/statistic-cards.types";
import type { CustomerStatisticsProps } from "../_types/customers.types";

export function CustomerStatistics({ statistics, isError, timeZone }: CustomerStatisticsProps) {
  const t = useTranslations("Admin.Customers.Statistics");
  const format = useFormatter();

  // Only worked out once there are numbers, so the server never reads the clock for it
  const today = () =>
    format.dateTime(new Date(), {
      day: "numeric",
      month: "long",
      timeZone,
      numberingSystem: "latn",
    });

  const cards: StatisticCard[] = [
    {
      label: t("total"),
      value: statistics?.totalCustomers,
      note: statistics && t("totalNote", { date: today() }),
      Icon: LayoutGrid,
      tone: "red",
    },
    {
      label: t("active"),
      value: statistics?.activeCustomers,
      note: t("activeNote"),
      Icon: Users,
      tone: "green",
    },
    {
      label: t("suspended"),
      value: statistics?.suspendedCustomers,
      note: t("suspendedNote"),
      Icon: TriangleAlert,
      tone: "red",
    },
  ];

  return <StatisticCards label={t("label")} cards={cards} isError={isError} />;
}
