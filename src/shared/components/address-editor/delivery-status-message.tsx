import { CircleAlert, CircleCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Spinner } from "@/components/ui/spinner";
import type { DeliveryStatusMessageProps } from "@/shared/_types/address-editor.types";

export function DeliveryStatusMessage({ delivery }: DeliveryStatusMessageProps) {
  const t = useTranslations("AddressPage.delivery");
  const isEnglish = useLocale() === "en";

  if (delivery.status === "idle") {
    return <p className="text-sm text-muted-foreground">{t("idle")}</p>;
  }

  if (delivery.status === "loading") {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner />
        {t("loading")}
      </p>
    );
  }

  if (delivery.status === "available") {
    const { nameAr, nameEn, deliveryFee } = delivery.zone;
    return (
      <p className="flex items-center gap-2 text-sm font-bold text-success">
        <CircleCheck aria-hidden="true" className="size-4.5 shrink-0" />
        {t("available", { zone: (isEnglish && nameEn) || nameAr, fee: deliveryFee })}
      </p>
    );
  }

  return (
    <p className="flex items-center gap-2 text-sm font-bold text-destructive">
      <CircleAlert aria-hidden="true" className="size-4.5 shrink-0" />
      {t(delivery.status)}
    </p>
  );
}
