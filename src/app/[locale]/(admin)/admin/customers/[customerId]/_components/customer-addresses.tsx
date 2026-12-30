import { useLocale, useTranslations } from "next-intl";
import { OrderSection } from "../../../orders/[orderId]/_components/order-section";
import type { CustomerAddressesProps } from "../_types/customer-details.types";

export function CustomerAddresses({ addresses }: CustomerAddressesProps) {
  const t = useTranslations("Admin.Customers.Details.Addresses");
  // An order's page names these the same way
  const tLocation = useTranslations("Admin.Orders.Details.Location");
  const comma = useLocale() === "ar" ? "، " : ", ";

  return (
    <OrderSection title={t("title")}>
      {addresses.length === 0 ? (
        <p className="text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {addresses.map((address) => {
            const { buildingNumber, floor, apartment, landmark, deliveryNotes } = address;
            const details = [
              buildingNumber && tLocation("building", { value: buildingNumber }),
              floor && tLocation("floor", { value: floor }),
              apartment && tLocation("apartment", { value: apartment }),
            ].filter(Boolean);
            const notes = [
              landmark && t("landmark", { value: landmark }),
              deliveryNotes && t("notes", { value: deliveryNotes }),
            ].filter(Boolean);

            return (
              <li key={address.id} className="text-muted-foreground wrap-anywhere">
                <p>
                  <bdi>{address.label}</bdi> · <bdi>{address.formattedAddress}</bdi>
                  {details.length > 0 && `${comma}${details.join(comma)}`}
                </p>
                {notes.length > 0 && <p className="text-xs">{notes.join(" · ")}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </OrderSection>
  );
}
