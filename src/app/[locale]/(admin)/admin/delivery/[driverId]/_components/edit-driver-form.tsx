import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
// A driver's name and phone follow the same rules as a customer's
import { buildCustomerFormSchema } from "@/features/admin-customers/_schemas/admin-customers.schema";
import { getProfileChanges } from "@/features/admin-customers/_utils/customer.utils";
import { ErrorField } from "@/shared/components/error-field";
import type { EditDriverFormProps } from "../_types/driver-details.types";

export function EditDriverForm({
  profile,
  isSaving,
  isStale,
  onSave,
  onCancel,
  children,
}: EditDriverFormProps) {
  const t = useTranslations("Admin.Drivers.Details.Edit");
  const id = useId();
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(
      buildCustomerFormSchema(profile, {
        nameTooShort: t("validation.nameTooShort"),
        invalidName: t("validation.invalidName"),
        phoneInvalid: t("validation.phoneInvalid"),
        phoneRequired: t("validation.phoneRequired"),
      }),
    ),
    // Read once. A refetch behind the dialog must not replace what the admin typed
    defaultValues: { name: profile.name, phoneNumber: profile.phoneNumber ?? "" },
  });
  const [name, phoneNumber] = useWatch({ control, name: ["name", "phoneNumber"] });
  const hasChanges = Object.keys(getProfileChanges({ name, phoneNumber }, profile)).length > 0;

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={handleSubmit((values) => onSave(getProfileChanges(values, profile)))}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-name`}>{t("name")}</Label>
        <Input
          id={`${id}-name`}
          {...register("name")}
          autoComplete="off"
          dir="auto"
          readOnly={isSaving}
          isError={!!errors.name}
          aria-describedby={errors.name ? `${id}-name-error` : undefined}
        />
        <ErrorField id={`${id}-name-error`} error={errors.name} />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-phone`}>{t("phone")}</Label>
        <Input
          id={`${id}-phone`}
          {...register("phoneNumber")}
          type="tel"
          inputMode="tel"
          autoComplete="off"
          dir="ltr"
          className="rtl:text-right"
          readOnly={isSaving}
          isError={!!errors.phoneNumber}
          aria-describedby={errors.phoneNumber ? `${id}-phone-error` : undefined}
        />
        <ErrorField id={`${id}-phone-error`} error={errors.phoneNumber} />
      </div>

      {/* What went wrong with the save */}
      {children}

      <DialogFooter>
        <Button type="button" variant="outline" disabled={isSaving} onClick={onCancel}>
          {t("cancel")}
        </Button>
        <Button
          type="submit"
          loading={isSaving}
          disabled={!hasChanges || isStale}
          // Keeps the keyboard focus here while it saves
          focusableWhenDisabled={isSaving}
        >
          {t("save")}
        </Button>
      </DialogFooter>
    </form>
  );
}
