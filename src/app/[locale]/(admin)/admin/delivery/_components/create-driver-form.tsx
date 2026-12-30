import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { type FieldError, useForm, type UseFormRegisterReturn } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import { buildDriverFormSchema } from "@/features/admin-drivers/_schemas/admin-drivers.schema";
import { ErrorField } from "@/shared/components/error-field";
import type { CreateDriverFormProps } from "../_types/drivers.types";

const fields = [
  { name: "name", type: "text", dir: "auto" },
  { name: "username", type: "text", dir: "ltr" },
  { name: "email", type: "email", dir: "ltr" },
  { name: "phoneNumber", type: "tel", dir: "ltr" },
] as const;

export function CreateDriverForm({ isSaving, onSave, onCancel, children }: CreateDriverFormProps) {
  const t = useTranslations("Admin.Drivers.Create");
  const id = useId();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(
      buildDriverFormSchema({
        invalidName: t("validation.invalidName"),
        invalidUsername: t("validation.invalidUsername"),
        invalidEmail: t("validation.invalidEmail"),
        invalidPhone: t("validation.invalidPhone"),
        invalidPassword: t("validation.invalidPassword"),
        passwordMismatch: t("validation.passwordMismatch"),
      }),
    ),
    defaultValues: {
      name: "",
      username: "",
      email: "",
      phoneNumber: "",
      password: "",
      confirmPassword: "",
    },
  });

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={handleSubmit((values) => onSave(values, setError))}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map(({ name, type, dir }) => (
          <div key={name} className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor={`${id}-${name}`}>{t(name)}</Label>
            <Input
              id={`${id}-${name}`}
              {...register(name)}
              type={type}
              dir={dir}
              className={dir === "ltr" ? "rtl:text-right" : undefined}
              // The admin's own saved details must not be filled in here
              autoComplete="off"
              autoCapitalize={name === "name" ? undefined : "none"}
              spellCheck={false}
              readOnly={isSaving}
              isError={!!errors[name]}
              aria-describedby={errors[name] ? `${id}-${name}-error` : undefined}
            />
            <ErrorField id={`${id}-${name}-error`} error={errors[name]} />
          </div>
        ))}
        <PasswordField
          id={`${id}-password`}
          label={t("password")}
          // Checks the confirmation again when this changes
          registration={register("password", { deps: "confirmPassword" })}
          error={errors.password}
          isSaving={isSaving}
        />
        <PasswordField
          id={`${id}-confirm`}
          label={t("confirmPassword")}
          registration={register("confirmPassword")}
          error={errors.confirmPassword}
          isSaving={isSaving}
        />
      </div>

      {/* What went wrong with the save */}
      {children}

      <DialogFooter>
        <Button type="button" variant="outline" disabled={isSaving} onClick={onCancel}>
          {t("cancel")}
        </Button>
        {/* Keeps the keyboard focus here while it saves */}
        <Button type="submit" loading={isSaving} focusableWhenDisabled={isSaving}>
          {t("save")}
        </Button>
      </DialogFooter>
    </form>
  );
}

function PasswordField({
  id,
  label,
  registration,
  error,
  isSaving,
}: {
  id: string;
  label: string;
  registration: UseFormRegisterReturn;
  error: FieldError | undefined;
  isSaving: boolean;
}) {
  const t = useTranslations("Admin.Drivers.Create");
  const [isVisible, setVisible] = useState(false);

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <InputGroup>
        <InputGroupInput
          id={id}
          {...registration}
          type={isVisible ? "text" : "password"}
          dir="ltr"
          className="rtl:text-right"
          autoComplete="new-password"
          autoCapitalize="none"
          spellCheck={false}
          readOnly={isSaving}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            size="icon-sm"
            aria-label={t(isVisible ? "hidePassword" : "showPassword", { field: label })}
            aria-controls={id}
            onClick={() => setVisible((visible) => !visible)}
          >
            {isVisible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      <ErrorField id={`${id}-error`} error={error} />
    </div>
  );
}
