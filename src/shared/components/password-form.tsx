"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-clinet";
import { ErrorBox } from "@/shared/components/error-box";
import { ErrorField } from "@/shared/components/error-field";
import { createPasswordSchema, type PasswordSchemaType } from "../_schemas/password.schema";

const fields = [
  { name: "currentPassword", autoComplete: "current-password" },
  { name: "newPassword", autoComplete: "new-password" },
  { name: "confirmPassword", autoComplete: "new-password" },
] as const;

export function PasswordForm() {
  const t = useTranslations("AccountPage.password");
  const validation = useTranslations("AccountPage.validation");
  const { register, handleSubmit, reset, formState: { errors } } = useForm({
    resolver: zodResolver(createPasswordSchema(validation)),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });

  const { mutate, isPending, isSuccess, error } = useMutation({
    mutationFn: async ({ currentPassword, newPassword }: PasswordSchemaType) => {
      const { error } = await authClient.changePassword({
        currentPassword,
        newPassword,
        // Signs out the other devices, in case someone else knew the old password
        revokeOtherSessions: true,
      });
      if (error) throw new Error(t(error.code === "INVALID_PASSWORD" ? "wrongPassword" : "error"));
    },
    onSuccess: () => reset(),
  });

  return (
    <form noValidate className="flex flex-col gap-3.5" onSubmit={handleSubmit((data) => mutate(data))}>
      {fields.map(({ name, autoComplete }) => (
        <div key={name} className="flex flex-col gap-1.5">
          <Label htmlFor={name}>{t(name)}</Label>
          <Input
            inputSize="lg"
            id={name}
            {...register(name)}
            isError={!!errors[name]}
            aria-describedby={errors[name] ? `${name}-error` : undefined}
            type="password"
            autoComplete={autoComplete}
            placeholder={t(`placeholders.${name}`)}
          />
          <ErrorField id={`${name}-error`} error={errors[name]} />
        </div>
      ))}

      <ErrorBox error={error?.message} />
      {isSuccess && (
        <p role="status" className="text-sm font-bold text-success">{t("success")}</p>
      )}

      <Button type="submit" loading={isPending} disabled={isPending} className="self-end">
        {t("submit")}
      </Button>
    </form>
  );
}
