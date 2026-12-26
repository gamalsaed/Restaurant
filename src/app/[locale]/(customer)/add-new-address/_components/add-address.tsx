"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import type { MapRef } from "react-map-gl/maplibre";
import { Skeleton } from "@/components/ui/skeleton";
import { useDeliveryStatus } from "../_hooks/use-delivery-status";
import { useReverseGeocoding } from "../_hooks/use-geocoding";
import { createAddressSchema } from "../_schema/address.schema";
import type { AddressSuggestion } from "../_types/geocoding.types";
import type { Coordinates } from "../_types/map.types";
import { roundCoordinates, toLngLat } from "../_utils/coordinates.utils";
import { AddressDetailsForm } from "./address-details-form";
import { AddressSelectionPanel } from "./address-selection-panel";

// MapLibre needs the browser, so it never renders on the server
const AddressLocationMap = dynamic(
  () => import("./address-location-map").then((module) => module.AddressLocationMap),
  { ssr: false, loading: () => <Skeleton className="h-105 rounded-xl md:h-130" /> },
);

export function AddAddress() {
  const validation = useTranslations("AddressPage.validation");
  const mapRef = useRef<MapRef>(null);
  // The map and the panel both read this one, and both change it
  const [location, setLocation] = useState<Coordinates | null>(null);
  const [isConfirmed, setIsConfirmed] = useState(false);

  const address = useReverseGeocoding(location);
  const delivery = useDeliveryStatus(location);
  const form = useForm({
    resolver: zodResolver(createAddressSchema(validation)),
    defaultValues: {
      formattedAddress: "",
      label: "",
      buildingNumber: "",
      floor: "",
      apartment: "",
      landmark: "",
      deliveryNotes: "",
    },
  });

  function selectLocation(newLocation: Coordinates) {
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
    address.saveSuggestion({ ...suggestion, location });
    goToLocation(location);
  }

  function confirmLocation() {
    if (!location) return;
    form.setValue("latitude", location.latitude);
    form.setValue("longitude", location.longitude);
    form.setValue("formattedAddress", address.data?.formattedAddress ?? "");
    form.setValue("buildingNumber", address.data?.buildingNumber ?? "");
    setIsConfirmed(true);
  }

  // Next.js keeps this page when the customer leaves, so empty it for the next address
  function resetPage() {
    form.reset();
    setLocation(null);
    setIsConfirmed(false);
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
          address={address.data}
          isAddressLoading={address.isFetching}
          isAddressError={address.isError}
          onAddressRetry={() => address.refetch()}
          delivery={delivery}
          onLocationSelect={goToLocation}
          onSuggestionSelect={selectSuggestion}
          onConfirm={confirmLocation}
        />
      </div>

      {isConfirmed && <AddressDetailsForm form={form} onSaved={resetPage} />}
    </div>
  );
}
