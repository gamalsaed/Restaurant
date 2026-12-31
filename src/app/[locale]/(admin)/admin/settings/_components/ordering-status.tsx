import { useTranslations } from "next-intl";
import { useId } from "react";
import { Controller, useFormContext, useWatch } from "react-hook-form";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type {
  AdminSettings,
  SettingsFormValues,
} from "@/features/admin-settings/_types/admin-settings.types";
import { toFormValues } from "@/features/admin-settings/_utils/admin-settings-form.utils";

export function OrderingStatus({ opened, isSaving }: { opened: AdminSettings; isSaving: boolean }) {
  const t = useTranslations("Admin.Settings.status");
  const id = useId();
  const { control } = useFormContext<SettingsFormValues>();
  const isOpen = useWatch({ control, name: "isOpen" });
  const isUnsaved = isOpen !== toFormValues(opened).isOpen;

  return (
    <div className="flex flex-col items-start gap-2 rounded-lg border p-3">
      <div className="flex w-full items-center justify-between gap-3">
        <Label htmlFor={id}>{t("label")}</Label>
        <Controller
          control={control}
          name="isOpen"
          render={({ field }) => (
            <Switch
              id={id}
              inputRef={field.ref}
              checked={field.value}
              onCheckedChange={field.onChange}
              readOnly={isSaving}
              aria-describedby={`${id}-state ${id}-hint`}
            />
          )}
        />
      </div>
      <Badge
        id={`${id}-state`}
        variant={isOpen ? "success" : "destructive"}
        className="h-auto min-h-7.25 whitespace-normal"
      >
        {t(isOpen ? "open" : "closed")}
      </Badge>
      <p id={`${id}-hint`} className="text-xs leading-4.5 text-muted-foreground">
        {t("hint")}
      </p>
      {/* Always here, so screen readers hear it when the text appears */}
      <p role="status" className="text-xs leading-4.5 font-bold text-warning empty:sr-only">
        {isUnsaved && t("unsaved")}
      </p>
    </div>
  );
}
