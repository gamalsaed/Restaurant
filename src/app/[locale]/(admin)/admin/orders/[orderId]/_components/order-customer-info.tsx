import { useTranslations } from "next-intl";
import type { OrderSectionProps } from "../_types/order-details.types";
import { DetailRow, OrderSection } from "./order-section";

export function OrderCustomerInfo({ order }: Pick<OrderSectionProps, "order">) {
  const t = useTranslations("Admin.Orders.Details.Customer");

  return (
    <OrderSection title={t("title")}>
      <dl className="flex flex-col gap-3">
        <DetailRow label={t("name")}>
          <bdi>{order.customer.name}</bdi>
        </DetailRow>
        <DetailRow label={t("phone")}>
          <span dir="ltr">{order.customer.phone}</span>
        </DetailRow>
        <DetailRow label={t("deliveryNotes")}>
          <bdi>{order.deliveryAddress?.deliveryNotes || t("noNotes")}</bdi>
        </DetailRow>
      </dl>
    </OrderSection>
  );
}
