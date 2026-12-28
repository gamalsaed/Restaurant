import type {
  AddressDetails,
  AddressSuggestion,
  GeocodingFeature,
  GeocodingResponse,
} from "../_types/geocoding.types";
import type { Coordinates } from "../_types/delivery-zone.types";
import { toLngLat } from "./coordinates.utils";

export const mapTilerKey = process.env.NEXT_PUBLIC_MAPTILER_API_KEY;

async function fetchFeatures(query: string, params: Record<string, string>, signal: AbortSignal) {
  const search = new URLSearchParams({ key: mapTilerKey ?? "", ...params });
  const response = await fetch(
    `https://api.maptiler.com/geocoding/${encodeURIComponent(query)}.json?${search}`,
    { signal },
  );
  if (!response.ok) throw new Error(`Geocoding failed with status ${response.status}`);

  const { features }: GeocodingResponse = await response.json();
  return features;
}

// The first feature is the closest match, the others and their parents fill in the rest
function toAddressDetails(features: GeocodingFeature[]): AddressDetails {
  const places = features.flatMap((feature) => [feature, ...(feature.context ?? [])]);
  const find = (...types: string[]) => {
    for (const type of types) {
      const place = places.find(({ id }) => id.startsWith(`${type}.`));
      if (place) return place.text;
    }
    return null;
  };

  return {
    formattedAddress: features[0].place_name,
    street: find("address", "road"),
    buildingNumber: features.find(({ id }) => id.startsWith("address."))?.address ?? null,
    neighborhood: find("neighbourhood"),
    district: find("municipal_district", "locality"),
    city: find("municipality", "joint_municipality", "place"),
    governorate: find("region"),
    country: find("country"),
  };
}

export async function searchAddresses(
  query: string,
  locale: string,
  signal: AbortSignal,
): Promise<AddressSuggestion[]> {
  const features = await fetchFeatures(query, { language: locale, country: "eg" }, signal);

  return features.map((feature) => ({
    id: feature.id,
    location: { longitude: feature.center[0], latitude: feature.center[1] },
    address: toAddressDetails([feature]),
  }));
}

// Null when there is no known address at this place
export async function reverseGeocode(
  location: Coordinates,
  locale: string,
  signal: AbortSignal,
): Promise<AddressDetails | null> {
  const features = await fetchFeatures(toLngLat(location).join(","), { language: locale }, signal);
  return features.length > 0 ? toAddressDetails(features) : null;
}
