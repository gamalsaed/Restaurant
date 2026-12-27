import type { StreetResponse } from "../addresses/_types/address.types";

// A computer without GPS can be wrong by kilometers
export const maxAccuracyMeters = 200;

// The first reading is often the worst, so wait 5 seconds after it for a better one
export function getBestPosition() {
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

// Null when the map has no name for the place
export function formatStreet({ address = {} }: StreetResponse, locale: string) {
  const city = address.city ?? address.town ?? address.village ?? address.state;
  // In Alexandria the district comes as "hamlet"
  const district = address.suburb ?? address.hamlet;
  const parts = [address.road, address.neighbourhood, district, city].filter(Boolean);
  if (parts.length === 0) return null;

  return parts.join(locale === "ar" ? "، " : ", ");
}
