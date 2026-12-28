"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-clinet";
import { ErrorBox } from "@/shared/components/error-box";
import { ErrorField } from "@/shared/components/error-field";
import { createProfileSchema, type ProfileSchemaType } from "../_schemas/account.schema";
import type { ProfileFormProps } from "../_types/account.types";

export function ProfileForm({ user }: ProfileFormProps) {
  const t = useTranslations("AccountPage");
  const validation = useTranslations("AccountPage.validation");
  const router = useRouter();
  const { register, handleSubmit, reset, formState: { errors } } = useForm({
    resolver: zodResolver(createProfileSchema(validation)),
    defaultValues: { name: user.name, phoneNumber: user.phoneNumber ?? "" },
  });

  const { mutate, isPending, error, reset: clearError } = useMutation({
    mutationFn: async (data: ProfileSchemaType) => {
      const { error } = await authClient.updateUser(data);
      if (error) throw new Error(t("edit.error"));
    },
    onSuccess: (_, data) => {
      reset(data);
      toast.success(t("edit.success"));
      router.push("/account");
    },
  });

  const cancel = () => {
    // Next keeps the page in memory, so the unsaved values would still be here next time
    reset();
    clearError();
    router.push("/account");
  };

  return (
    <form noValidate className="flex flex-col gap-3.5" onSubmit={handleSubmit((data) => mutate(data))}>
      <h2 className="text-xl leading-7.25 font-bold">{t("edit.contact")}</h2>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="name">{t("edit.name")}</Label>
        <Input
          inputSize="lg"
          id="name"
          {...register("name")}
          isError={!!errors.name}
          aria-describedby={errors.name ? "name-error" : undefined}
          autoComplete="name"
        />
        <ErrorField id="name-error" error={errors.name} />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="phoneNumber">{t("phone")}</Label>
        <Input
          inputSize="lg"
          id="phoneNumber"
          {...register("phoneNumber")}
          isError={!!errors.phoneNumber}
          aria-describedby={errors.phoneNumber ? "phoneNumber-error" : undefined}
          type="tel"
          autoComplete="tel"
          placeholder="01000001284"
          className="rtl:text-right"
          dir="ltr"
        />
        <ErrorField id="phoneNumber-error" error={errors.phoneNumber} />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="email">{t("email")}</Label>
        {/* The customer signs in with it, so it can't be changed here */}
        <Input
          inputSize="lg"
          id="email"
          type="email"
          value={user.email}
          readOnly
          aria-describedby="email-hint"
          className="bg-disabled rtl:text-right"
          dir="ltr"
        />
        <p id="email-hint" className="text-xs text-muted-foreground">{t("edit.emailHint")}</p>
      </div>

      <ErrorBox error={error?.message} />

      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" disabled={isPending} onClick={cancel}>
          {t("edit.cancel")}
        </Button>
        <Button type="submit" loading={isPending} disabled={isPending}>
          {t("edit.submit")}
        </Button>
      </div>
    </form>
  );
}
