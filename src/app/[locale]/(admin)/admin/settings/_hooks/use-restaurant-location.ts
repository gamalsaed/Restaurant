import { useMutation } from "@tanstack/react-query";
import { useEffect, useLayoutEffect } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import type {
  AdminSettings,
  SettingsFormValues,
} from "@/features/admin-settings/_types/admin-settings.types";
import { toFormValues } from "@/features/admin-settings/_utils/admin-settings-form.utils";
import { useReverseGeocoding } from "@/shared/_hooks/use-geocoding";
import type { Coordinates } from "@/shared/_types/delivery-zone.types";
import { roundCoordinates } from "@/shared/_utils/coordinates.utils";
import { getCurrentCoordinates } from "@/shared/_utils/geolocation.utils";

// The place on the map, kept in the settings form so it is saved with everything else
export function useRestaurantLocation(opened: AdminSettings, isSaving: boolean) {
  const { control, setValue, clearErrors } = useFormContext<SettingsFormValues>();
  const [latitude, longitude, formattedAddress] = useWatch({
    control,
    name: ["latitude", "longitude", "formattedAddress"],
  });
  const location = latitude === null || longitude === null ? null : { latitude, longitude };
  const saved = toFormValues(opened);
  const isSaved = (place: Coordinates | null) =>
    (place?.latitude ?? null) === saved.latitude &&
    (place?.longitude ?? null) === saved.longitude;

  // Only a place picked here is looked up. The saved one keeps the address it has
  const needsAddress = location !== null && !isSaved(location) && !formattedAddress;
  const geocoding = useReverseGeocoding(needsAddress ? location : null);
  // The coordinates are in the query's key, so this is never the answer for an older place
  const found = geocoding.data?.formattedAddress;

  useEffect(() => {
    // 500 is the most the API takes
    if (found && !isSaving) setValue("formattedAddress", found.slice(0, 500));
  }, [found, isSaving, setValue]);

  const {
    mutate: askBrowser,
    reset: cancelLocate,
    isPending: isLocating,
    error: locatingError,
  } = useMutation({ mutationFn: getCurrentCoordinates });

  // A GPS answer that is still on its way belongs to what was on the screen before
  useLayoutEffect(() => cancelLocate, [cancelLocate, opened, isSaving]);

  function write(place: Coordinates | null, address: string) {
    // A slow GPS answer must not replace what was picked after it
    cancelLocate();
    setValue("latitude", place?.latitude ?? null);
    setValue("longitude", place?.longitude ?? null);
    // Going back to the saved place brings its own address back
    setValue("formattedAddress", isSaved(place) ? saved.formattedAddress : address.slice(0, 500));
    clearErrors(["latitude", "longitude", "formattedAddress"]);
  }

  return {
    location,
    formattedAddress,
    isUnsaved: !isSaved(location),
    isAddressLoading: needsAddress && geocoding.isFetching,
    isAddressError: needsAddress && geocoding.isError && !geocoding.isFetching,
    retryAddress: () => void geocoding.refetch(),
    isLocating,
    locatingError,
    locate: (onFound: (place: Coordinates) => void) =>
      askBrowser(undefined, { onSuccess: onFound }),
    // Without an address, one is looked up
    select: (place: Coordinates, address = "") => {
      const rounded = roundCoordinates(place);
      write(rounded, address);
      return rounded;
    },
    clear: () => write(null, ""),
  };
}
