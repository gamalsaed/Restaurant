"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorBox } from "@/shared/components/error-box";
import { ErrorField } from "@/shared/components/error-field";
import { useCreateAddress } from "../_hooks/use-create-address";
import type { AddressDetailsFormProps } from "../_types/address.types";

const fields = [
  { name: "label", className: "sm:col-span-2" },
  { name: "formattedAddress", className: "sm:col-span-4" },
  { name: "buildingNumber", className: "sm:col-span-2" },
  { name: "floor", className: "sm:col-span-2" },
  { name: "apartment", className: "sm:col-span-2" },
  { name: "deliveryNotes", className: "sm:col-span-3" },
  { name: "landmark", className: "sm:col-span-3" },
] as const;

export function AddressDetailsForm({ form, onSaved }: AddressDetailsFormProps) {
  const t = useTranslations("AddressPage.details");
  const { mutate, isPending, error } = useCreateAddress();
  const { register, handleSubmit, formState: { errors } } = form;

  return (
    <Card className="p-4 md:p-5.5">
      <form
        noValidate
        className="flex flex-col gap-3.5"
        onSubmit={handleSubmit((values) => mutate(values, { onSuccess: onSaved }))}
      >
        <h2 className="text-[21px] leading-7.5 font-bold">{t("title")}</h2>

        <div className="grid gap-3.5 sm:grid-cols-6">
          {fields.map(({ name, className }) => (
            <div key={name} className={`flex flex-col gap-1.5 ${className}`}>
              <Label htmlFor={name}>{t(name)}</Label>
              <Input
                inputSize="lg"
                id={name}
                {...register(name)}
                // This form shows up after confirming the place, so take the customer to it
                autoFocus={name === "label"}
                isError={!!errors[name]}
                aria-describedby={errors[name] ? `${name}-error` : undefined}
                placeholder={t(`${name}Placeholder`)}
              />
              <ErrorField id={`${name}-error`} error={errors[name]} />
            </div>
          ))}
        </div>

        <ErrorBox error={error} />
        <Button type="submit" loading={isPending} className="self-start">
          {t("save")}
        </Button>
      </form>
    </Card>
  );
}
