import type { AddressSource } from "../_schemas/address.schema";
import type { Address } from "../_types/address.types";
import type { DeliveryStatus } from "../_types/address-editor.types";
import type { Coordinates } from "../_types/delivery-zone.types";

// Fixed pages, so nobody can send the customer to another site through the URL
export const returnPaths = {
  account: "/account/addresses",
  checkout: "/checkout",
} as const satisfies Record<AddressSource, string>;

export function getAddressFormValues(address?: Address) {
  return {
    label: address?.label ?? "",
    formattedAddress: address?.formattedAddress ?? "",
    latitude: address?.latitude,
    longitude: address?.longitude,
    buildingNumber: address?.buildingNumber ?? "",
    floor: address?.floor ?? "",
    apartment: address?.apartment ?? "",
    landmark: address?.landmark ?? "",
    deliveryNotes: address?.deliveryNotes ?? "",
  };
}

export function isSamePlace(a: Coordinates, b: Coordinates) {
  return a.latitude === b.latitude && a.longitude === b.longitude;
}

// A new place replaces what the last place filled in, but never what the customer typed
export function fillFromPlace(current: string, lastFilled: string, found: string) {
  return current === "" || current === lastFilled ? found : current;
}

export function canUseLocation(status: DeliveryStatus["status"], source: AddressSource) {
  if (source === "checkout") return status === "available";
  return status !== "idle" && status !== "loading";
}
