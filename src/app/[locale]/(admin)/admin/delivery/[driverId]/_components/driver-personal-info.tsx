import { useTranslations } from "next-intl";
import { DetailRow, OrderSection } from "../../../orders/[orderId]/_components/order-section";
import { useOrderFormat } from "../../../orders/[orderId]/_hooks/use-order-format";
import type { DriverSectionProps } from "../_types/driver-details.types";

export function DriverPersonalInfo({ driver, ...settings }: DriverSectionProps) {
  const t = useTranslations("Admin.Drivers.Details.Personal");
  const format = useOrderFormat(settings);

  return (
    <OrderSection title={t("title")}>
      <dl className="flex flex-col gap-3">
        <DetailRow label={t("name")}>
          <bdi>{driver.name}</bdi>
        </DetailRow>
        <DetailRow label={t("username")}>
          <span dir="ltr">{driver.username || "—"}</span>
        </DetailRow>
        <DetailRow label={t("email")}>
          <span dir="ltr">{driver.email}</span>
        </DetailRow>
        <DetailRow label={t("phone")}>
          <span dir="ltr">{driver.phoneNumber || "—"}</span>
        </DetailRow>
        <DetailRow label={t("createdAt")}>{format.day(driver.createdAt)}</DetailRow>
      </dl>
    </OrderSection>
  );
}
