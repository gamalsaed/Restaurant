import type { Coordinates } from "../_types/delivery-zone.types";

// Alexandria. Where the map opens before the customer picks a place, never saved as their address
export const DEFAULT_CENTER: Coordinates = { latitude: 31.2005, longitude: 29.901 };

// MapLibre, Turf and MapTiler all want longitude first
export function toLngLat({ longitude, latitude }: Coordinates): [number, number] {
  return [longitude, latitude];
}

// The database keeps 6 decimals, about 10 cm
export function roundCoordinates({ latitude, longitude }: Coordinates): Coordinates {
  return { latitude: Number(latitude.toFixed(6)), longitude: Number(longitude.toFixed(6)) };
}

export function formatCoordinates({ latitude, longitude }: Coordinates) {
  return `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
}
