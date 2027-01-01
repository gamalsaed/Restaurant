import { MapPin } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import type { CustomerOrderDetails } from "@/shared/_types/customer-order.types";

// The summary and address cards of a saved order, for the confirmation and tracking screens.
// With `moreLabel` the summary is short: subtotal, date and payment wait in a closed section,
// and the parent gives the column its width
export function SavedOrderCards({
  order,
  timeZone,
  moreLabel,
}: {
  order: CustomerOrderDetails;
  // The restaurant's, from its settings
  timeZone: string;
  moreLabel?: string;
}) {
  const t = useTranslations("OrderConfirmationPage");
  const tSummary = useTranslations("CheckoutPage.summary");
  const tAddress = useTranslations("CheckoutPage.address");
  const tDetails = useTranslations("AccountPage.addresses");
  const tOrders = useTranslations("AccountPage.orders");
  const format = useFormatter();
  const isEnglish = useLocale() === "en";

  const address = order.deliveryAddress;
  const addressLine =
    address &&
    [
      address.formattedAddress,
      address.buildingNumber && tDetails("buildingValue", { value: address.buildingNumber }),
      address.floor && tDetails("floorValue", { value: address.floor }),
      address.apartment && tDetails("apartmentValue", { value: address.apartment }),
    ]
      .filter(Boolean)
      .join(isEnglish ? ", " : "، ");

  const price = (amount: string) => tSummary("price", { price: Number(amount) });

  const details = [
    {
      label: tOrders("date"),
      value: format.dateTime(new Date(order.createdAt), {
        dateStyle: "long",
        timeStyle: "short",
        timeZone,
      }),
    },
    { label: t("paymentMethod"), value: tOrders(`paymentMethod.${order.paymentMethod}`) },
    { label: t("paymentStatus"), value: t(`paymentStatuses.${order.paymentStatus}`) },
  ];

  const subtotalRow = (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{t("subtotal")}</dt>
      <dd className="shrink-0 font-bold">{price(order.subtotal)}</dd>
    </div>
  );
  const detailRows = details.map(({ label, value }) => (
    <div key={label} className="flex justify-between gap-4">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-end font-bold">{value}</dd>
    </div>
  ));

  return (
    <div className={`flex min-w-0 flex-col gap-4 ${moreLabel ? "" : "lg:w-99 lg:shrink-0"}`}>
      <Card className="gap-3 p-4 md:p-5.5">
        <h2 className="text-[21px] leading-7.5 font-black">{tSummary("title")}</h2>
        <dl className="flex flex-col gap-3">
          {order.items.map((item) => {
            const name = (isEnglish && item.productNameEn) || item.productNameAr;
            const choices = [
              (isEnglish && item.variantNameEn) || item.variantNameAr,
              item.weightGrams && tOrders("weight", { grams: item.weightGrams }),
              ...item.extras.map((extra) => (isEnglish && extra.nameEn) || extra.nameAr),
            ].filter(Boolean);

            return (
              <div key={item.id} className="flex justify-between gap-4">
                <dt className="min-w-0 text-muted-foreground wrap-anywhere">
                  {tSummary("item", { quantity: item.quantity, name })}
                  {choices.length > 0 && (
                    <span className="block text-xs">{choices.join(" • ")}</span>
                  )}
                </dt>
                <dd className="shrink-0 font-bold text-secondary-foreground">
                  {price(item.lineTotal)}
                </dd>
              </div>
            );
          })}
          {!moreLabel && subtotalRow}
          {order.couponCode && (
            <div className="flex justify-between gap-4">
              <dt className="min-w-0 text-muted-foreground">
                {tSummary("discount")} <bdi>{order.couponCode}</bdi>
              </dt>
              <dd className="shrink-0 font-bold text-success">
                <bdi>{tSummary("minusPrice", { price: Number(order.discount) })}</bdi>
              </dd>
            </div>
          )}
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{tSummary("delivery")}</dt>
            <dd className="shrink-0 font-bold">{price(order.deliveryFee)}</dd>
          </div>
          <Separator />
          <div className="flex justify-between gap-4 font-bold">
            <dt>{tSummary("total")}</dt>
            <dd className="shrink-0 text-secondary-foreground">{price(order.total)}</dd>
          </div>
          {!moreLabel && (
            <>
              <Separator />
              {detailRows}
            </>
          )}
        </dl>
        {moreLabel && (
          <details>
            <summary className="w-fit cursor-pointer rounded-sm text-xs font-bold text-primary">
              {moreLabel}
            </summary>
            <dl className="mt-3 flex flex-col gap-3">
              {subtotalRow}
              {detailRows}
            </dl>
          </details>
        )}
      </Card>

      {addressLine && (
        <Card className="gap-2 p-4 md:p-5.5">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <MapPin aria-hidden="true" className="size-5 shrink-0 text-primary" />
            {tAddress("title")}
          </h2>
          <p className="text-muted-foreground wrap-anywhere">{addressLine}</p>
        </Card>
      )}
    </div>
  );
}
