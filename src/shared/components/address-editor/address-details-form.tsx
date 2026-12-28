"use client";

import { cn } from "cn";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link } from "@/i18n/navigation";
import type { AddressDetailsFormProps } from "@/shared/_types/address-editor.types";
import { ErrorBox } from "@/shared/components/error-box";
import { ErrorField } from "@/shared/components/error-field";

const fields = [
  { name: "label", className: "sm:col-span-2" },
  { name: "formattedAddress", className: "sm:col-span-4" },
  { name: "buildingNumber", className: "sm:col-span-2" },
  { name: "floor", className: "sm:col-span-2" },
  { name: "apartment", className: "sm:col-span-2" },
  { name: "deliveryNotes", className: "sm:col-span-3" },
  { name: "landmark", className: "sm:col-span-3" },
] as const;

export function AddressDetailsForm({
  form,
  mode,
  autoFocus,
  saving,
  cancelHref,
}: AddressDetailsFormProps) {
  const t = useTranslations("AddressPage");
  // Next.js keeps hidden pages with this same form, so plain ids would repeat
  const formId = useId();
  const { register, handleSubmit, formState: { errors } } = form;

  return (
    <Card className="p-4 md:p-5.5">
      <form noValidate className="flex flex-col gap-3.5" onSubmit={handleSubmit(saving.save)}>
        <h2 className="text-[21px] leading-7.5 font-bold">{t("details.title")}</h2>

        <div className="grid gap-3.5 sm:grid-cols-6">
          {fields.map(({ name, className }) => {
            const id = `${formId}-${name}`;
            return (
              <div key={name} className={`flex flex-col gap-1.5 ${className}`}>
                <Label htmlFor={id}>{t(`details.${name}`)}</Label>
                <Input
                  inputSize="lg"
                  id={id}
                  {...register(name)}
                  // This form shows up after confirming the place, so take the customer to it
                  autoFocus={autoFocus && name === "label"}
                  isError={!!errors[name]}
                  aria-describedby={errors[name] ? `${id}-error` : undefined}
                  placeholder={t(`details.${name}Placeholder`)}
                />
                <ErrorField id={`${id}-error`} error={errors[name]} />
              </div>
            );
          })}
        </div>

        <ErrorBox error={saving.error} />
        <div className="flex flex-wrap gap-2.5">
          <Button type="submit" loading={saving.isSaving}>
            {t(mode === "edit" ? "details.update" : "details.save")}
          </Button>
          <Link href={cancelHref} className={cn(buttonVariants({ variant: "outline" }))}>
            {t("cancel")}
          </Link>
        </div>
      </form>
    </Card>
  );
}
