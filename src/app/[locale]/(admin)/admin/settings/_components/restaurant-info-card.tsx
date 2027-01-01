import { Bell } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { Controller, useFormContext } from "react-hook-form";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { SettingsFormValues } from "@/features/admin-settings/_types/admin-settings.types";
import type { RestaurantInfoCardProps } from "../_types/settings-page.types";
import { TextField } from "./text-field";

export function RestaurantInfoCard({ currency, timeZone, isSaving }: RestaurantInfoCardProps) {
  const t = useTranslations("Admin.Settings");
  const id = useId();
  const { control } = useFormContext<SettingsFormValues>();
  // Only shown, so they are not part of the form and are never sent
  const fixed = [
    { key: "currency", value: currency },
    { key: "timezone", value: timeZone },
  ] as const;

  return (
    <Card className="gap-4 p-4 md:p-5">
      <h2 className="text-xl leading-8 font-bold">{t("info.title")}</h2>

      <TextField
        name="nameAr"
        label={t("info.nameAr")}
        dir="rtl"
        lang="ar"
        aria-required="true"
        isSaving={isSaving}
      />
      <TextField
        name="nameEn"
        label={t("info.nameEn")}
        dir="ltr"
        lang="en"
        className="rtl:text-right"
        isSaving={isSaving}
      />
      <TextField
        name="contactEmail"
        label={t("info.email")}
        type="email"
        dir="ltr"
        className="rtl:text-right"
        isSaving={isSaving}
      />
      <TextField
        name="phoneNumber"
        label={t("info.phone")}
        type="tel"
        inputMode="tel"
        dir="ltr"
        className="rtl:text-right"
        isSaving={isSaving}
      />
      <TextField
        name="addressAr"
        label={t("info.addressAr")}
        hint={t("info.addressHint")}
        dir="rtl"
        lang="ar"
        isSaving={isSaving}
      />
      <TextField
        name="addressEn"
        label={t("info.addressEn")}
        dir="ltr"
        lang="en"
        className="rtl:text-right"
        isSaving={isSaving}
      />

      <div className="flex flex-col gap-1.5">
        <div className="grid gap-4 sm:grid-cols-2">
          {fixed.map(({ key, value }) => (
            <div key={key} className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-${key}`}>{t(`info.${key}`)}</Label>
              <Input
                id={`${id}-${key}`}
                value={value}
                readOnly
                dir="ltr"
                className="bg-disabled text-muted-foreground rtl:text-right"
                aria-describedby={`${id}-fixed`}
              />
            </div>
          ))}
        </div>
        <p id={`${id}-fixed`} className="text-xs leading-4.5 text-muted-foreground">
          {t("info.fixedHint")}
        </p>
      </div>

      <div className="flex flex-col gap-2 border-t pt-4">
        <h3 className="font-bold">{t("notifications.title")}</h3>
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor={`${id}-orders`}>
            <Bell aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            {t("notifications.newOrders")}
          </Label>
          <Controller
            control={control}
            name="notifyNewOrders"
            render={({ field }) => (
              <Switch
                id={`${id}-orders`}
                inputRef={field.ref}
                checked={field.value}
                onCheckedChange={field.onChange}
                readOnly={isSaving}
                aria-describedby={`${id}-orders-hint`}
              />
            )}
          />
        </div>
        <p id={`${id}-orders-hint`} className="text-xs leading-4.5 text-muted-foreground">
          {t("notifications.newOrdersHint")}
        </p>
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor={`${id}-outcomes`}>
            <Bell aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            {t("notifications.outcomes")}
          </Label>
          <Controller
            control={control}
            name="notifyDeliveryOutcome"
            render={({ field }) => (
              <Switch
                id={`${id}-outcomes`}
                inputRef={field.ref}
                checked={field.value}
                onCheckedChange={field.onChange}
                readOnly={isSaving}
                aria-describedby={`${id}-outcomes-hint`}
              />
            )}
          />
        </div>
        <p id={`${id}-outcomes-hint`} className="text-xs leading-4.5 text-muted-foreground">
          {t("notifications.outcomesHint")}
        </p>
      </div>
    </Card>
  );
}
