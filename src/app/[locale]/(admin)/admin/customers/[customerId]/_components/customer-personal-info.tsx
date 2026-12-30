import { useTranslations } from "next-intl";
import { DetailRow, OrderSection } from "../../../orders/[orderId]/_components/order-section";
import { useOrderFormat } from "../../../orders/[orderId]/_hooks/use-order-format";
import type { CustomerPersonalInfoProps } from "../_types/customer-details.types";

export function CustomerPersonalInfo({ customer, ...settings }: CustomerPersonalInfoProps) {
  const t = useTranslations("Admin.Customers.Details.Personal");
  const format = useOrderFormat(settings);

  return (
    <OrderSection title={t("title")}>
      <dl className="flex flex-col gap-3">
        <DetailRow label={t("name")}>
          <bdi>{customer.name}</bdi>
        </DetailRow>
        <DetailRow label={t("email")}>
          <span dir="ltr">{customer.email}</span>
        </DetailRow>
        <DetailRow label={t("phone")}>
          <span dir="ltr">{customer.phoneNumber || "—"}</span>
        </DetailRow>
        <DetailRow label={t("createdAt")}>{format.day(customer.createdAt)}</DetailRow>
      </dl>
    </OrderSection>
  );
}
