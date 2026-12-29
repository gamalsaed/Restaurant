import { useLocale, useTranslations } from "next-intl";
import type { AdminOrderItem } from "@/features/admin-orders/_types/admin-order-details.types";
import { useOrderFormat } from "../_hooks/use-order-format";
import type { OrderSectionProps, RestaurantFormat } from "../_types/order-details.types";
import { getName, splitLineTotal } from "../_utils/order-details.utils";
import { DetailRow, OrderSection } from "./order-section";

export function OrderItems({ order, ...settings }: OrderSectionProps) {
  const t = useTranslations("Admin.Orders.Details.Items");

  return (
    <OrderSection title={t("title")}>
      {order.items.length === 0 && <p className="text-muted-foreground">{t("empty")}</p>}
      <div className="flex flex-col gap-5">
        {order.items.map((item) => (
          <Item key={item.id} item={item} {...settings} />
        ))}
      </div>
    </OrderSection>
  );
}

function Item({ item, ...settings }: RestaurantFormat & { item: AdminOrderItem }) {
  const t = useTranslations("Admin.Orders.Details.Items");
  const locale = useLocale();
  const { price } = useOrderFormat(settings);

  const amounts = splitLineTotal(item);
  const name = [
    getName(locale, item.productNameAr, item.productNameEn),
    item.variantNameAr && getName(locale, item.variantNameAr, item.variantNameEn),
    item.weightGrams && t("weight", { grams: item.weightGrams }),
  ]
    .filter(Boolean)
    .join(" · ");
  const unitPrice = price(item.unitPrice);

  return (
    <dl className="flex flex-col gap-3">
      <DetailRow
        label={
          <>
            {t("item", { quantity: item.quantity, name })}
            {(item.quantity > 1 || item.weightGrams) && (
              <span className="block text-xs">
                {t(item.weightGrams ? "perKilo" : "perUnit", { price: unitPrice })}
              </span>
            )}
          </>
        }
      >
        {price(amounts?.base ?? item.lineTotal)}
      </DetailRow>

      {item.extras.map((extra, index) => {
        const quantity = extra.quantityPerItem * item.quantity;
        const extraName = getName(locale, extra.nameAr, extra.nameEn);
        return (
          <DetailRow
            key={extra.id}
            label={
              quantity > 1
                ? t("extraTimes", { name: extraName, quantity })
                : t("extra", { name: extraName })
            }
          >
            {amounts ? price(amounts.extras[index]) : "—"}
          </DetailRow>
        );
      })}

      {/* Without extras the first row is already the total */}
      {amounts && item.extras.length > 0 && (
        <DetailRow label={t("itemTotal")}>{price(item.lineTotal)}</DetailRow>
      )}

      {item.customerNotes && (
        <DetailRow label={t("notes")}>
          <bdi>{item.customerNotes}</bdi>
        </DetailRow>
      )}
    </dl>
  );
}
