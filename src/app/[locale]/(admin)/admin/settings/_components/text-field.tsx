import { useId } from "react";
import { useFormContext } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { SettingsFormValues } from "@/features/admin-settings/_types/admin-settings.types";
import { ErrorField } from "@/shared/components/error-field";
import type { TextFieldProps } from "../_types/settings-page.types";

export function TextField({ name, label, hint, pairedWith, isSaving, ...props }: TextFieldProps) {
  const id = useId();
  const {
    register,
    formState: { errors },
  } = useFormContext<SettingsFormValues>();
  const error = errors[name];
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        autoComplete="off"
        {...props}
        {...register(name, { deps: pairedWith })}
        readOnly={isSaving}
        isError={!!error}
        aria-describedby={described || undefined}
      />
      {hint && (
        <p id={`${id}-hint`} className="text-xs leading-4.5 text-muted-foreground">
          {hint}
        </p>
      )}
      <ErrorField id={`${id}-error`} error={error} />
    </div>
  );
}
