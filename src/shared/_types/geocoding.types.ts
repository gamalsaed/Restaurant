import type { Coordinates } from "./delivery-zone.types";

// Only the parts of the MapTiler response we read
type GeocodingPlace = {
  // Starts with the place type, like "municipality.46425"
  id: string;
  text: string;
};

export type GeocodingFeature = GeocodingPlace & {
  place_name: string;
  // [longitude, latitude]
  center: [number, number];
  // The house number, only on some addresses
  address?: string;
  context?: GeocodingPlace[];
};

export type GeocodingResponse = {
  features: GeocodingFeature[];
};

// Null means MapTiler doesn't know it, never guess these
export type AddressDetails = {
  formattedAddress: string;
  street: string | null;
  buildingNumber: string | null;
  neighborhood: string | null;
  district: string | null;
  city: string | null;
  governorate: string | null;
  country: string | null;
};

export type AddressSuggestion = {
  id: string;
  location: Coordinates;
  address: AddressDetails;
};
