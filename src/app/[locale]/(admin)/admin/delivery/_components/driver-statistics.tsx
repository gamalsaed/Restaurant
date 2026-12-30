import { LayoutGrid, TriangleAlert, Users } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { StatisticCards } from "../../../_components/statistic-cards";
import type { StatisticCard } from "../../../_types/statistic-cards.types";
import type { DriverStatisticsProps } from "../_types/drivers.types";

export function DriverStatistics({ statistics, isError, timeZone }: DriverStatisticsProps) {
  const t = useTranslations("Admin.Drivers.Statistics");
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
      value: statistics?.totalDrivers,
      note: statistics && t("totalNote", { date: today() }),
      Icon: LayoutGrid,
      tone: "red",
    },
    {
      label: t("available"),
      value: statistics?.availableDrivers,
      note: t("availableNote"),
      Icon: Users,
      tone: "green",
    },
    {
      label: t("suspended"),
      value: statistics?.suspendedDrivers,
      note: t("suspendedNote"),
      Icon: TriangleAlert,
      tone: "red",
    },
  ];

  return <StatisticCards label={t("label")} cards={cards} isError={isError} />;
}
