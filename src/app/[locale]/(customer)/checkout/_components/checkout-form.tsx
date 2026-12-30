"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Banknote, MapPin } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "cn";
import { Controller, useForm, useWatch, type SubmitHandler } from "react-hook-form";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Link } from "@/i18n/navigation";
import { ErrorBox } from "@/shared/components/error-box";
import { ErrorField } from "@/shared/components/error-field";
import { OptionLabel } from "@/shared/components/option-label";
import { createCheckoutSchema, type CheckoutSchemaType } from "../_schema/checkout.schema";
import type { CheckoutFormProps } from "../_types/checkout.types";
import { getFormValues } from "../_utils/checkout";
import { OrderSummary } from "./order-summary";

// Out of 6 columns: three short fields on the first row, two long ones on the second
const addressFields = [
  { name: "buildingNumber", className: "sm:col-span-2" },
  { name: "floor", className: "sm:col-span-2" },
  { name: "apartment", className: "sm:col-span-2" },
  { name: "deliveryNotes", className: "sm:col-span-3" },
  { name: "landmark", className: "sm:col-span-3" },
] as const;

export function CheckoutForm({ lines, hasUnavailable, addresses }: CheckoutFormProps) {
  const t = useTranslations("CheckoutPage");
  const validation = useTranslations("CheckoutPage.validation");
  const { register, control, reset, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(createCheckoutSchema(validation)),
    defaultValues: getFormValues(addresses[0]),
  });

  const addressId = useWatch({ control, name: "addressId" });
  const deliveryFee = addresses.find(({ id }) => id === addressId)?.deliveryFee ?? null;

  const onSubmit: SubmitHandler<CheckoutSchemaType> = async () => {
    // The button is off too, but Enter in a field also submits
    if (hasUnavailable) return;
    // TODO: send the order to the server
  };

  return (
    <form
      noValidate
      onSubmit={handleSubmit(onSubmit)}
      className="grid items-start gap-4.5 md:gap-6 lg:grid-cols-[1fr_minmax(0,25rem)]"
    >
      <div className="flex min-w-0 flex-col gap-4.5">
        <Card className="gap-3.5 p-4 md:p-5.5">
          <h2 id="address-title" className="text-[21px] leading-7.5 font-bold">
            {t("address.title")}
          </h2>

          {addresses.length > 0 && (
            <Controller
              name="addressId"
              control={control}
              render={({ field }) => (
                <RadioGroup
                  aria-labelledby="address-title"
                  value={field.value}
                  // The fields below belong to the address, so they change with it
                  onValueChange={(id) =>
                    reset(getFormValues(addresses.find((address) => address.id === id)))
                  }
                >
                  {addresses.map((address) => (
                    <OptionLabel key={address.id} className="items-start">
                      <RadioGroupItem value={address.id} className="mt-0.5" />
                      <span className="flex min-w-0 flex-col gap-1">
                        {address.label}
                        <span className="text-[13px] font-normal text-muted-foreground">
                          {address.formattedAddress}
                        </span>
                      </span>
                    </OptionLabel>
                  ))}
                </RadioGroup>
              )}
            />
          )}

          <Link
            href="/add-new-address"
          >
            <Button variant="outline" className="w-full m-0" >
              {t("address.pickOnMap")}
              <MapPin aria-hidden="true" className="size-4.5" />
            </Button>
          </Link>
          <ErrorField error={errors.addressId} />

          <div className="grid gap-3.5 sm:grid-cols-6">
            {addressFields.map(({ name, className }) => (
              <div key={name} className={`flex flex-col gap-1.5 ${className}`}>
                <Label htmlFor={name}>{t(`address.${name}`)}</Label>
                <Input
                  inputSize="lg"
                  id={name}
                  {...register(name)}
                  isError={!!errors[name]}
                  aria-describedby={errors[name] ? `${name}-error` : undefined}
                  placeholder={t(`address.${name}Placeholder`)}
                />
                <ErrorField id={`${name}-error`} error={errors[name]} />
              </div>
            ))}
          </div>
        </Card>

        <Card className="gap-3.5 p-4 md:p-5.5">
          <h2 className="text-[21px] leading-7.5 font-bold">{t("payment.title")}</h2>
          {/* Cash is the only way to pay for now, so there is nothing to pick */}
          <p className="flex min-h-11 items-center gap-2 rounded-lg bg-background px-3 font-bold">
            <Banknote aria-hidden="true" className="size-4.5 text-success" />
            {t("payment.cash")}
          </p>
          <p className="text-xs text-muted-foreground">{t("payment.hint")}</p>
        </Card>
      </div>

      <div className="flex flex-col gap-3.5">
        {hasUnavailable && (
          <>
            <ErrorBox error={t("unavailable")} />
            <Link href="/cart" className={cn(buttonVariants({ variant: "outline" }))}>
              {t("reviewCart")}
            </Link>
          </>
        )}
        <OrderSummary lines={lines} deliveryFee={deliveryFee}>
          <Button type="submit" loading={isSubmitting} disabled={hasUnavailable} className="w-full">
            {t("confirm")}
            <ArrowLeft aria-hidden="true" className="size-4.5 ltr:rotate-180" />
          </Button>
        </OrderSummary>
        <p className="text-xs text-muted-foreground">{t("confirmHint")}</p>
      </div>
    </form>
  );
}
