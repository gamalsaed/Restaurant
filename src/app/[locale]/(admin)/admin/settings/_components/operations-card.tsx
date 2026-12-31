import { Info } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { isDistancePricingConfigured } from "@/features/admin-settings/_utils/admin-settings-form.utils";
import type { OperationsCardProps } from "../_types/settings-page.types";
import { MoneyField } from "./money-field";
import { OrderingStatus } from "./ordering-status";
import { TextField } from "./text-field";

export function OperationsCard({
  opened,
  saved,
  currency,
  delivery,
  isSaving,
}: OperationsCardProps) {
  const t = useTranslations("Admin.Settings");
  const locale = useLocale();
  const zoneNames = delivery.zones.map(({ nameAr, nameEn }) =>
    locale === "en" ? (nameEn ?? nameAr) : nameAr,
  );

  return (
    <Card className="gap-4 p-4 md:p-5">
      <h2 className="text-xl leading-8 font-bold">{t("operations.title")}</h2>

      <OrderingStatus opened={opened} isSaving={isSaving} />

      <div className="flex flex-col gap-1.5">
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <TextField
            name="openingTime"
            pairedWith="closingTime"
            label={t("hours.opening")}
            type="time"
            dir="ltr"
            className="rtl:text-right"
            isSaving={isSaving}
          />
          <TextField
            name="closingTime"
            pairedWith="openingTime"
            label={t("hours.closing")}
            type="time"
            dir="ltr"
            className="rtl:text-right"
            isSaving={isSaving}
          />
        </div>
        <p className="text-xs leading-4.5 text-muted-foreground">{t("hours.hint")}</p>
      </div>

      <MoneyField
        name="minimumOrderAmount"
        label={t("money.minimumOrder")}
        currency={currency}
        isSaving={isSaving}
      />

      <Alert variant="info" role="note">
        <Info aria-hidden="true" />
        <AlertDescription>
          {t(isDistancePricingConfigured(saved) ? "money.distancePricing" : "money.zonePricing")}
        </AlertDescription>
      </Alert>
      <MoneyField
        name="pricePerKm"
        label={t("money.pricePerKm")}
        currency={currency}
        isSaving={isSaving}
      />
      <MoneyField
        name="minimumDeliveryFee"
        label={t("money.minimumFee")}
        hint={t("money.minimumFeeHint")}
        currency={currency}
        isSaving={isSaving}
      />

      <dl className="flex flex-col gap-3 border-t pt-4">
        <div>
          <dt className="text-[13px] font-bold">{t("areas.title")}</dt>
          <dd className="wrap-anywhere text-muted-foreground">
            {zoneNames.length > 0 ? zoneNames.join(" · ") : t("areas.none")}
          </dd>
        </div>
        <div>
          <dt className="text-[13px] font-bold">{t("payment.title")}</dt>
          <dd className="text-muted-foreground">
            {delivery.paymentMethods.map((method) => t(`payment.methods.${method}`)).join(" · ")}
          </dd>
        </div>
      </dl>
    </Card>
  );
}
