import { Phone } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import type { ActiveDelivery, DriverOrderItem } from "@/shared/_types/driver-orders.types";
import { useDriverFormat } from "../../../../_hooks/use-driver-format";
import type { DriverPageProps } from "../../../../_types/driver.types";
import { DeliverDialog } from "./deliver-dialog";
import { DeliveryLocation } from "./delivery-location";
import { FailureDialog } from "./failure-dialog";

export function ActiveOrder({ order, userId, ...settings }: DriverPageProps & { order: ActiveDelivery }) {
  const t = useTranslations("Driver.details");
  const isEnglish = useLocale() === "en";
  const format = useDriverFormat(settings);
  const { address } = order;

  function getItemName(item: DriverOrderItem) {
    const variant = (isEnglish && item.variantNameEn) || item.variantNameAr;
    const details = [variant, item.weightGrams && t("weight", { grams: item.weightGrams })].filter(Boolean);
    return `${(isEnglish && item.productNameEn) || item.productNameAr}${details.length > 0 ? ` (${details.join(" · ")})` : ""}`;
  }

  const places = address
    ? [
        address.buildingNumber && t("building", { value: address.buildingNumber }),
        address.floor && t("floor", { value: address.floor }),
        address.apartment && t("apartment", { value: address.apartment }),
        address.landmark,
      ].filter(Boolean)
    : [];

  return (
    <>
      <div>
        <p className="text-xs font-bold text-primary">{t("assigned")}</p>
        <h2 className="text-2xl font-bold">
          <bdi>#B-{order.orderNumber}</bdi>
        </h2>
        <p className="text-sm text-muted-foreground">
          {t("assignedAt", { time: format.time(order.assignedAt) })}
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 md:items-start">
        <Card className="gap-3.5 px-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">{t("customer")}</p>
              <p className="text-base font-bold wrap-anywhere">{order.customerName}</p>
              <p className="text-muted-foreground">
                <bdi dir="ltr">{order.customerPhone}</bdi>
              </p>
            </div>
            <a
              href={`tel:${order.customerPhone}`}
              aria-label={t("call")}
              className={buttonVariants({ variant: "outline", size: "icon" })}
            >
              <Phone aria-hidden="true" className="text-primary" />
            </a>
          </div>
          <Separator />
          <div className="wrap-anywhere">
            <p className="text-xs text-muted-foreground">{t("address")}</p>
            {address ? (
              <>
                {address.zoneName && <p className="font-bold">{address.zoneName}</p>}
                <p className="font-bold">
                  <bdi>{address.formattedAddress}</bdi>
                </p>
                {places.length > 0 && <p className="text-muted-foreground">{places.join(" · ")}</p>}
              </>
            ) : (
              <p className="text-muted-foreground">{t("noAddress")}</p>
            )}
          </div>
          {address?.deliveryNotes && (
            <div className="rounded-lg bg-warning-surface p-3 wrap-anywhere">
              <p className="text-xs font-bold text-warning">{t("instructions")}</p>
              <p dir="auto">{address.deliveryNotes}</p>
            </div>
          )}
        </Card>

        {address && <DeliveryLocation {...address} />}

        <Card className="gap-3.5 px-4 md:col-start-1">
          <div>
            <p className="text-xs text-muted-foreground">{t("items")}</p>
            <ul className="mt-1 flex flex-col gap-1">
              {order.items.map((item) => (
                <li key={item.id} className="font-bold wrap-anywhere">
                  {item.quantity} × {getItemName(item)}
                  {item.extras.map((extra) => (
                    <p key={extra.id} className="text-sm font-normal text-muted-foreground">
                      {t("extra", {
                        name: (isEnglish && extra.nameEn) || extra.nameAr,
                        quantity: extra.quantityPerItem * item.quantity,
                      })}
                    </p>
                  ))}
                </li>
              ))}
            </ul>
          </div>
          <Separator />
          <div className="flex items-center justify-between gap-3">
            <p className="text-muted-foreground">{t("toCollect")}</p>
            <p className="text-xl font-bold text-primary">{format.price(order.cashToCollect)}</p>
          </div>
        </Card>
      </div>

      <div className="sticky bottom-0 z-10 -mx-4 mt-auto -mb-5 flex flex-col gap-2.5 border-t bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row md:-mx-6 md:-mb-7 md:px-6">
        <DeliverDialog order={order} userId={userId} amount={format.price(order.cashToCollect)} />
        <FailureDialog order={order} userId={userId} />
      </div>
    </>
  );
}
