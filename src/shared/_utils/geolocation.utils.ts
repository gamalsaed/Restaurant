import type { Coordinates } from "../_types/delivery-zone.types";

export type GeolocationFailure = "unsupported" | "denied" | "unavailable" | "timeout";

export class GeolocationFailedError extends Error {
  constructor(public reason: GeolocationFailure) {
    super(reason);
  }
}

// Codes 1, 2 and 3 of GeolocationPositionError
const reasons: Record<number, GeolocationFailure> = {
  1: "denied",
  2: "unavailable",
  3: "timeout",
};

export function getCurrentCoordinates() {
  return new Promise<Coordinates>((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new GeolocationFailedError("unsupported"));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
      ({ code }) => reject(new GeolocationFailedError(reasons[code] ?? "unavailable")),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  });
}
