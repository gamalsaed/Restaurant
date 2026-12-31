import { useId } from "react";
import { useFormContext } from "react-hook-form";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import type { SettingsFormValues } from "@/features/admin-settings/_types/admin-settings.types";
import { ErrorField } from "@/shared/components/error-field";
import type { MoneyFieldProps } from "../_types/settings-page.types";

// Text, not a number input: it accepts Arabic digits and never rounds
export function MoneyField({ name, label, currency, hint, isSaving }: MoneyFieldProps) {
  const id = useId();
  const {
    register,
    formState: { errors },
  } = useFormContext<SettingsFormValues>();
  const error = errors[name];
  const described = [`${id}-currency`, hint && `${id}-hint`, error && `${id}-error`]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <InputGroup>
        <InputGroupInput
          id={id}
          {...register(name)}
          inputMode="decimal"
          autoComplete="off"
          dir="ltr"
          className="rtl:text-right"
          readOnly={isSaving}
          aria-invalid={!!error || undefined}
          aria-describedby={described}
        />
        <InputGroupAddon align="inline-end">
          <span id={`${id}-currency`}>{currency}</span>
        </InputGroupAddon>
      </InputGroup>
      {hint && (
        <p id={`${id}-hint`} className="text-xs leading-4.5 text-muted-foreground">
          {hint}
        </p>
      )}
      <ErrorField id={`${id}-error`} error={error} />
    </div>
  );
}
