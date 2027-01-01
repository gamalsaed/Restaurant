"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Banknote, MapPin } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useRestaurantAvailability } from "@/features/restaurant-availability/_hooks/use-restaurant-availability";
import { Link } from "@/i18n/navigation";
import { ErrorField } from "@/shared/components/error-field";
import { OptionLabel } from "@/shared/components/option-label";
import { useDeliveryQuote } from "../_hooks/use-delivery-quote";
import { createCheckoutSchema } from "../_schema/checkout.schema";
import type { CheckoutFormProps } from "../_types/checkout.types";
import { getFormValues, getOrderTotal } from "../_utils/checkout";
import { PlaceOrderError } from "../_utils/place-order.utils";
import { CouponCard } from "./coupon-card";
import { OrderSummary } from "./order-summary";
import { PlaceOrderErrorAlert } from "./place-order-error";

// Out of 6 columns: three short fields on the first row, two long ones on the second
const addressFields = [
  { name: "buildingNumber", className: "sm:col-span-2" },
  { name: "floor", className: "sm:col-span-2" },
  { name: "apartment", className: "sm:col-span-2" },
  { name: "deliveryNotes", className: "sm:col-span-3" },
  { name: "landmark", className: "sm:col-span-3" },
] as const;

export function CheckoutForm({
  userId,
  canRecover = false,
  lines,
  coupon,
  addresses,
  refusedProblem,
  onSubmit,
  onAddressChange,
  isPending,
  isBlocked,
  children,
}: CheckoutFormProps) {
  const t = useTranslations("CheckoutPage");
  const validation = useTranslations("CheckoutPage.validation");
  const { register, control, reset, handleSubmit, formState } = useForm({
    resolver: zodResolver(createCheckoutSchema(validation)),
    defaultValues: getFormValues(addresses[0]),
  });
  // dirtyFields has to be read while rendering, or reset can't know what was typed
  const { errors, dirtyFields } = formState;
  // The address as the customer picked it. A background refresh must not replace it
  const [reviewed, setReviewed] = useState(addresses.at(0));

  const addressId = useWatch({ control, name: "addressId" });
  const address = addresses.find(({ id }) => id === addressId);
  const { isOpen } = useRestaurantAvailability();
  const { data, error, isFetching, refetch } = useDeliveryQuote(userId, address);
  // A fee only counts when the last answer about this address was good
  const quote = error ? undefined : data;
  // Guests get the sign-in message and an empty choice gets its own, so neither is held back here
  const isAwaitingQuote = !!userId && !!address && !quote;
  // Edited or deleted elsewhere while this page was open
  const isAddressGone = !!reviewed && !address;
  const isAddressChanged = !!reviewed && !!address && address.version !== reviewed.version;
  const addressProblem = isAddressGone
    ? "not-found"
    : isAddressChanged
      ? "DELIVERY_ADDRESS_CHANGED"
      : refusedProblem;
  const blockedBy = isAddressGone
    ? "not-found"
    : isAddressChanged
      ? "DELIVERY_ADDRESS_CHANGED"
      : isAwaitingQuote
        ? "noQuote"
        : // The customer expects the discount, so the order waits for it or for the code to be removed
          coupon?.code && !coupon.discount
          ? "noCoupon"
          : undefined;
  const isDisabled = isBlocked || (!!blockedBy && !canRecover);

  function reviewAddress() {
    if (!address) return;
    // What the customer typed stays, the other fields follow the saved address
    reset(getFormValues(address), { keepDirtyValues: Object.keys(dirtyFields).length > 0 });
    setReviewed(address);
    onAddressChange();
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit((values) => {
        if (isDisabled || isPending) return;
        onSubmit(values, {
          expectedDeliveryFee: quote?.deliveryFee,
          expectedAddressVersion: reviewed?.version,
          expectedSubtotal: getOrderTotal(lines, null).toFixed(2),
          // In the order of the cart. A cart with an item that has no line can't be sent
          expectedLineTotals: lines.map(({ total }) => total.toFixed(2)),
          couponCode: coupon?.code,
          expectedDiscount: coupon?.discount,
          blockedBy,
        });
      })}
      className="grid items-start gap-4.5 md:gap-6 lg:grid-cols-[1fr_minmax(0,25rem)]"
    >
      <div className="flex min-w-0 flex-col gap-4.5">
        <Card className="gap-3.5 p-4 md:p-5.5">
          <h2 id="address-title" className="text-[21px] leading-7.5 font-black">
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
                  onValueChange={(id) => {
                    const picked = addresses.find((address) => address.id === id);
                    reset(getFormValues(picked));
                    setReviewed(picked);
                    onAddressChange();
                  }}
                  disabled={isPending}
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
                  readOnly={isPending}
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
          <h2 className="text-[21px] leading-7.5 font-black">{t("payment.title")}</h2>
          {/* Cash is the only way to pay for now, so there is nothing to pick */}
          <p className="flex min-h-11 items-center gap-2 rounded-lg bg-background px-3 font-bold">
            <Banknote aria-hidden="true" className="size-4.5 text-success" />
            {t("payment.cash")}
          </p>
          <p className="text-xs text-muted-foreground">{t("payment.hint")}</p>
        </Card>

        {coupon && <CouponCard coupon={coupon} isDisabled={isPending} />}
      </div>

      <div className="flex flex-col gap-3.5">
        <OrderSummary
          lines={lines}
          discount={coupon?.discount}
          delivery={{
            quote,
            isLoading: isFetching && !quote,
            needsAddress: !address,
            // While closed, the notice says why there is no fee
            error: isOpen && !isFetching ? error : null,
            canRecover,
            onRetry: () => void refetch(),
          }}
        >
          {addressProblem && (
            <div className="flex flex-col items-start gap-2">
              <PlaceOrderErrorAlert
                error={new PlaceOrderError(addressProblem)}
                sentItems={[]}
                lines={[]}
              />
              {isAddressChanged && (
                <Button type="button" variant="outline" onClick={reviewAddress} disabled={isPending}>
                  {t("address.reviewed")}
                </Button>
              )}
            </div>
          )}
          {children}
          <Button type="submit" loading={isPending} disabled={isDisabled} size="lg" className="w-full font-extrabold">
            {t(isPending ? "sending" : "confirm")}
            {!isPending && <ArrowLeft aria-hidden="true" className="size-4.5 ltr:rotate-180" />}
          </Button>
        </OrderSummary>
        <p className="text-xs text-muted-foreground">{t("confirmHint")}</p>
      </div>
    </form>
  );
}
