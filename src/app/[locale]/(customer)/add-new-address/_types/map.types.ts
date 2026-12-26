import type { RefObject } from "react";
import type { MapRef } from "react-map-gl/maplibre";
import type { DeliveryStatus } from "./address.types";

export type Coordinates = {
  latitude: number;
  longitude: number;
};

export type AddressLocationMapProps = {
  mapRef: RefObject<MapRef | null>;
  location: Coordinates | null;
  onLocationChange: (location: Coordinates) => void;
  delivery: DeliveryStatus;
};
