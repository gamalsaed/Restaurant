import { Check, CircleMinus, TriangleAlert, Truck } from "lucide-react";
import { useTranslations } from "next-intl";
import { StatisticCards } from "../../../../_components/statistic-cards";
import type { StatisticCard } from "../../../../_types/statistic-cards.types";
import { OrderSection } from "../../../orders/[orderId]/_components/order-section";
import type { DriverPerformanceProps } from "../_types/driver-details.types";

export function DriverPerformance({ driver }: DriverPerformanceProps) {
  const t = useTranslations("Admin.Drivers.Details.Performance");

  const cards: StatisticCard[] = [
    { label: t("active"), value: driver.activeCount, note: t("activeNote"), Icon: Truck, tone: "blue" },
    {
      label: t("delivered"),
      value: driver.deliveredCount,
      note: t("allTime"),
      Icon: Check,
      tone: "green",
    },
    {
      label: t("failed"),
      value: driver.failedCount,
      note: t("allTime"),
      Icon: TriangleAlert,
      tone: "red",
    },
    {
      label: t("withdrawn"),
      value: driver.withdrawnCount,
      note: t("allTime"),
      Icon: CircleMinus,
      tone: "gray",
    },
  ];

  return (
    <OrderSection title={t("title")}>
      <StatisticCards label={t("title")} cards={cards} isError={false} />
    </OrderSection>
  );
}
