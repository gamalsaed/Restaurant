import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useEffect, useState } from "react";
import type { AddressSuggestion } from "../_types/geocoding.types";
import type { Coordinates } from "../_types/delivery-zone.types";
import { mapTilerKey, reverseGeocode, searchAddresses } from "../_utils/geocoding.utils";

const MIN_SEARCH_LENGTH = 3;

export function useAddressSearch(text: string) {
  const locale = useLocale();
  const term = text.trim();
  const [debouncedTerm, setDebouncedTerm] = useState("");

  useEffect(() => {
    const timeout = setTimeout(() => setDebouncedTerm(term), 400);
    return () => clearTimeout(timeout);
  }, [term]);

  const isLongEnough = term.length >= MIN_SEARCH_LENGTH;
  // The term is in the key, so a slow old answer can't replace a newer one
  const { data, isError, isFetching } = useQuery({
    queryKey: ["address-search", debouncedTerm, locale],
    queryFn: ({ signal }) => searchAddresses(debouncedTerm, locale, signal),
    enabled: !!mapTilerKey && isLongEnough && debouncedTerm.length >= MIN_SEARCH_LENGTH,
    retry: 1,
  });

  const isWaiting = term !== debouncedTerm;
  return {
    suggestions: isLongEnough && !isWaiting ? (data ?? []) : [],
    isSearching: isLongEnough && (isWaiting || isFetching),
    isError: isLongEnough && !isWaiting && isError,
    isActive: isLongEnough,
  };
}

export function useReverseGeocoding(location: Coordinates | null) {
  const locale = useLocale();
  const queryClient = useQueryClient();
  const getKey = (place: Coordinates | null) => [
    "reverse-geocoding",
    place?.longitude,
    place?.latitude,
    locale,
  ];

  const query = useQuery({
    queryKey: getKey(location),
    queryFn: ({ signal }) => reverseGeocode(location!, locale, signal),
    enabled: !!mapTilerKey && !!location,
    staleTime: Infinity,
    retry: 1,
  });

  // A suggestion already has its address, so there is no need to ask again
  function saveSuggestion({ location, address }: AddressSuggestion) {
    queryClient.setQueryData(getKey(location), address);
  }

  return { ...query, saveSuggestion };
}
