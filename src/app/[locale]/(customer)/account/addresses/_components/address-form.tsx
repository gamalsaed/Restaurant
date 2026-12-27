"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { LocateFixed } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRef } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "@/i18n/navigation";
import { ErrorBox } from "@/shared/components/error-box";
import { ErrorField } from "@/shared/components/error-field";
import { findStreet, saveAddress } from "../_actions/address.actions";
import { createAddressSchema, type AddressSchemaType } from "../_schemas/address.schema";
import type { AddressFormProps } from "../_types/address.types";

// A computer without GPS can be wrong by kilometers
const maxAccuracyMeters = 200;

const buildingFields = ["buildingNumber", "floor", "apartment"] as const;

// The first reading is often the worst, so wait 5 seconds after it for a better one
function getBestPosition() {
  return new Promise<GeolocationPosition>((resolve, reject) => {
    let best: GeolocationPosition | undefined;

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        if (!best) {
          setTimeout(() => {
            navigator.geolocation.clearWatch(watchId);
            resolve(best ?? position);
          }, 5_000);
        }
        if (!best || position.coords.accuracy < best.coords.accuracy) best = position;
      },
      (error) => {
        // An error after a good reading doesn't matter
        if (best) return;
        navigator.geolocation.clearWatch(watchId);
        reject(error);
      },
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  });
}

export function AddressForm({ address }: AddressFormProps) {
  const t = useTranslations("AccountPage.addresses");
  const validation = useTranslations("AccountPage.addresses.validation");
  const locale = useLocale();
  const router = useRouter();
  const locationButton = useRef<HTMLButtonElement>(null);
  const { register, handleSubmit, setValue, reset, control, formState: { errors, dirtyFields } } = useForm({
    resolver: zodResolver(createAddressSchema(validation)),
    defaultValues: {
      label: address?.label ?? "",
      latitude: address?.latitude,
      longitude: address?.longitude,
      formattedAddress: address?.formattedAddress ?? "",
      buildingNumber: address?.buildingNumber ?? "",
      floor: address?.floor ?? "",
      apartment: address?.apartment ?? "",
      landmark: address?.landmark ?? "",
      deliveryNotes: address?.deliveryNotes ?? "",
    },
  });
  const [latitude, longitude] = useWatch({ control, name: ["latitude", "longitude"] });

  const street = useMutation({
    mutationFn: ({ latitude, longitude }: GeolocationCoordinates) =>
      findStreet(latitude, longitude, locale),
    onSuccess: (value) => setValue("formattedAddress", value, { shouldValidate: true }),
  });

  const location = useMutation<GeolocationPosition, GeolocationPositionError>({
    mutationFn: getBestPosition,
    onSuccess: ({ coords }) => {
      setValue("longitude", coords.longitude);
      setValue("latitude", coords.latitude, { shouldValidate: true });
      // Don't replace an address the customer typed, or write one that is likely wrong
      if (!dirtyFields.formattedAddress && coords.accuracy <= maxAccuracyMeters)
        street.mutate(coords);
    },
  });

  const accuracy = Math.round(location.data?.coords.accuracy ?? 0);

  const { mutate, isPending, isError } = useMutation({
    mutationFn: (data: AddressSchemaType) => saveAddress(data, address?.id),
    onSuccess: () => {
      // Next keeps the page in memory, so "add" would open with the old values
      if (!address) {
        reset();
        street.reset();
        location.reset();
      }
      router.push("/account/addresses");
    },
  });

  return (
    <form
      noValidate
      className="flex flex-col gap-3.5"
      onSubmit={(event) =>
        handleSubmit(
          (data) => mutate(data),
          // The location has no input to jump to, so go to its button
          (errors) => errors.latitude && locationButton.current?.focus(),
        )(event)
      }
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="label">{t("label")}</Label>
        <Input
          inputSize="lg"
          id="label"
          {...register("label")}
          isError={!!errors.label}
          aria-describedby={errors.label ? "label-error" : undefined}
          placeholder={t("labelPlaceholder")}
        />
        <ErrorField id="label-error" error={errors.label} />
      </div>

      <div className="flex flex-col items-start gap-1.5">
        <Button
          ref={locationButton}
          variant="outline"
          loading={location.isPending || street.isPending}
          disabled={location.isPending || street.isPending}
          onClick={() => location.mutate()}
          aria-describedby="location-hint location-status"
        >
          <LocateFixed aria-hidden="true" />
          {t("useLocation")}
        </Button>
        <p id="location-hint" className="text-xs text-muted-foreground">{t("locationHint")}</p>
        <div id="location-status" aria-live="polite">
          {latitude !== undefined && longitude !== undefined && (
            <p className="text-sm font-bold text-success">
              {t("locationSet")}{" "}
              <bdi className="font-normal text-muted-foreground">
                {latitude.toFixed(4)}, {longitude.toFixed(4)}
              </bdi>
            </p>
          )}
          {accuracy > maxAccuracyMeters && (
            <p className="text-xs font-bold text-destructive">
              {t("locationInaccurate", { meters: accuracy })}
            </p>
          )}
          <ErrorField id="location-error" error={errors.latitude} />
        </div>
        {/* 1 means the customer blocked the location */}
        <ErrorBox
          error={
            location.error
              ? t(location.error.code === 1 ? "locationBlocked" : "locationError")
              : undefined
          }
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="formattedAddress">{t("address")}</Label>
        <Input
          inputSize="lg"
          id="formattedAddress"
          {...register("formattedAddress")}
          isError={!!errors.formattedAddress}
          aria-describedby={errors.formattedAddress ? "formattedAddress-error" : undefined}
          autoComplete="street-address"
          placeholder={t("addressPlaceholder")}
        />
        <ErrorField id="formattedAddress-error" error={errors.formattedAddress} />
        <div aria-live="polite" className="text-xs text-muted-foreground">
          {street.isSuccess && !dirtyFields.formattedAddress && (
            <p>
              {t("streetNote")}{" "}
              <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noreferrer"
                className="underline"
              >
                <bdi>© OpenStreetMap</bdi>
              </a>
            </p>
          )}
          {street.isError && !dirtyFields.formattedAddress && <p>{t("streetError")}</p>}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3.5">
        {buildingFields.map((name) => (
          <div key={name} className="flex flex-col gap-1.5">
            <Label htmlFor={name}>{t(name)}</Label>
            <Input
              inputSize="lg"
              id={name}
              {...register(name)}
              isError={!!errors[name]}
              aria-describedby={errors[name] ? `${name}-error` : undefined}
            />
            <ErrorField id={`${name}-error`} error={errors[name]} />
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="landmark">{t("landmark")}</Label>
        <Input
          inputSize="lg"
          id="landmark"
          {...register("landmark")}
          isError={!!errors.landmark}
          aria-describedby={errors.landmark ? "landmark-error" : undefined}
          placeholder={t("landmarkPlaceholder")}
        />
        <ErrorField id="landmark-error" error={errors.landmark} />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="deliveryNotes">{t("notes")}</Label>
        <Textarea
          id="deliveryNotes"
          {...register("deliveryNotes")}
          isError={!!errors.deliveryNotes}
          aria-describedby={errors.deliveryNotes ? "deliveryNotes-error" : undefined}
          placeholder={t("notesPlaceholder")}
        />
        <ErrorField id="deliveryNotes-error" error={errors.deliveryNotes} />
      </div>

      <ErrorBox error={isError ? t("saveError") : undefined} />

      <Button type="submit" loading={isPending} disabled={isPending} className="self-end">
        {t("save")}
      </Button>
    </form>
  );
}
