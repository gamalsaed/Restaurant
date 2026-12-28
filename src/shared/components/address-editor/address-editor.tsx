"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { cn } from "cn";
import { useTranslations } from "next-intl";
import dynamic from "next/dynamic";
import { useLayoutEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import type { MapRef } from "react-map-gl/maplibre";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { useDeliveryStatus } from "@/shared/_hooks/use-delivery-status";
import { useReverseGeocoding } from "@/shared/_hooks/use-geocoding";
import { useSaveAddress } from "@/shared/_hooks/use-save-address";
import {
  buildAddressSchema,
  type AddressData,
  type AddressInput,
} from "@/shared/_schemas/address.schema";
import type {
  AddressEditorContentProps,
  AddressEditorProps,
} from "@/shared/_types/address-editor.types";
import type { Coordinates } from "@/shared/_types/delivery-zone.types";
import type { AddressSuggestion } from "@/shared/_types/geocoding.types";
import {
  fillFromPlace,
  getAddressFormValues,
  isSamePlace,
  returnPaths,
} from "@/shared/_utils/address-editor.utils";
import { roundCoordinates, toLngLat } from "@/shared/_utils/coordinates.utils";
import { getCurrentCoordinates } from "@/shared/_utils/geolocation.utils";
import { AddressDetailsForm } from "./address-details-form";
import { AddressSelectionPanel } from "./address-selection-panel";

// MapLibre needs the browser, so it never renders on the server
const AddressLocationMap = dynamic(
  () => import("./address-location-map").then((module) => module.AddressLocationMap),
  { ssr: false, loading: () => <Skeleton className="h-105 rounded-xl md:h-130" /> },
);

export function AddressEditor(props: AddressEditorProps) {
  const [visit, setVisit] = useState(0);
  // Lives out here because saving refreshes the address, and that starts the editor below again
  const saving = useSaveAddress(props);
  const { reset } = saving;

  // Next.js keeps this page when the customer leaves, so start clean for the next visit
  useLayoutEffect(
    () => () => {
      setVisit((visit) => visit + 1);
      reset();
    },
    [reset],
  );

  return (
    <AddressEditorContent
      key={`${visit}-${JSON.stringify(props.initialAddress)}`}
      {...props}
      saving={saving}
    />
  );
}

function AddressEditorContent({ mode, source, initialAddress, saving }: AddressEditorContentProps) {
  const t = useTranslations("AddressPage");
  const mapRef = useRef<MapRef>(null);
  // The map and the panel both read this one, and both change it
  const [location, setLocation] = useState<Coordinates | null>(
    initialAddress
      ? { latitude: initialAddress.latitude, longitude: initialAddress.longitude }
      : null,
  );
  const [isConfirmed, setIsConfirmed] = useState(mode === "edit");
  // What the last confirmed place wrote in the form. A saved building number counts as typed
  const filled = useRef({
    formattedAddress: initialAddress?.formattedAddress ?? "",
    buildingNumber: "",
  });

  // A saved address already has its text, so only look up places the customer picks
  const savedPlace =
    initialAddress && location && isSamePlace(location, initialAddress) ? initialAddress : null;
  const geocoding = useReverseGeocoding(savedPlace ? null : location);
  const place = savedPlace ?? geocoding.data;

  const delivery = useDeliveryStatus(location);
  const currentLocation = useMutation({ mutationFn: getCurrentCoordinates });
  const form = useForm<AddressInput, unknown, AddressData>({
    resolver: zodResolver(
      buildAddressSchema({
        labelRequired: t("validation.labelRequired"),
        addressRequired: t("validation.addressRequired"),
        tooLong: () => t("validation.tooLong"),
      }),
    ),
    defaultValues: getAddressFormValues(initialAddress),
  });

  function selectLocation(newLocation: Coordinates) {
    // A slow GPS answer must not replace the place picked after it
    currentLocation.reset();
    if (saving.error) saving.reset();
    setLocation(roundCoordinates(newLocation));
    // A new place has to be confirmed again
    setIsConfirmed(false);
  }

  function goToLocation(newLocation: Coordinates) {
    selectLocation(newLocation);
    mapRef.current?.flyTo({ center: toLngLat(newLocation), zoom: 16 });
  }

  function selectSuggestion(suggestion: AddressSuggestion) {
    const location = roundCoordinates(suggestion.location);
    geocoding.saveSuggestion({ ...suggestion, location });
    goToLocation(location);
  }

  function confirmLocation() {
    if (!location) return;
    form.setValue("latitude", location.latitude);
    form.setValue("longitude", location.longitude);
    for (const name of ["formattedAddress", "buildingNumber"] as const) {
      const found = place?.[name] ?? "";
      const current = form.getValues(name) ?? "";
      form.setValue(name, fillFromPlace(current, filled.current[name], found));
      filled.current[name] = found;
    }
    form.clearErrors();
    setIsConfirmed(true);
  }

  return (
    <div className="flex flex-col gap-4.5 md:gap-6">
      <div className="grid items-start gap-4.5 md:gap-6 lg:grid-cols-[1fr_minmax(0,25rem)]">
        <AddressLocationMap
          mapRef={mapRef}
          location={location}
          onLocationChange={selectLocation}
          delivery={delivery}
        />
        <AddressSelectionPanel
          location={location}
          formattedAddress={place?.formattedAddress}
          isAddressLoading={geocoding.isFetching}
          isAddressError={geocoding.isError}
          onAddressRetry={() => geocoding.refetch()}
          isLocating={currentLocation.isPending}
          locatingError={currentLocation.error}
          onLocate={() => currentLocation.mutate(undefined, { onSuccess: goToLocation })}
          delivery={delivery}
          source={source}
          onSuggestionSelect={selectSuggestion}
          onConfirm={confirmLocation}
        />
      </div>

      {isConfirmed ? (
        <AddressDetailsForm
          form={form}
          mode={mode}
          autoFocus={!savedPlace}
          saving={saving}
          cancelHref={returnPaths[source]}
        />
      ) : (
        <Link
          href={returnPaths[source]}
          className={cn(buttonVariants({ variant: "outline" }), "self-start")}
        >
          {t("cancel")}
        </Link>
      )}
    </div>
  );
}
