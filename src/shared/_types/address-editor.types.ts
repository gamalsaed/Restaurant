import type { RefObject } from "react";
import type { UseFormReturn } from "react-hook-form";
import type { MapRef } from "react-map-gl/maplibre";
import type { AddressData, AddressInput, AddressSource } from "../_schemas/address.schema";
import type { ServiceErrorCode } from "../_utils/service-error.utils";
import type { Address } from "./address.types";
import type { Coordinates, ZoneCheck } from "./delivery-zone.types";
import type { AddressSuggestion } from "./geocoding.types";

export type AddressEditorProps =
  | { mode: "create"; source: AddressSource; initialAddress?: never }
  | { mode: "edit"; source: "account"; initialAddress: Address };

export type AddressEditorShellProps = {
  title: string;
  description: string;
  children: React.ReactNode;
};

export type DeliveryStatus = ZoneCheck | { status: "idle" | "loading" | "error" };

export type SaveAddressError =
  | "unauthorized"
  | "forbidden"
  | "invalid"
  | "server"
  | ServiceErrorCode;

export type SaveAddressResult = { error: SaveAddressError | null };

export type AddressSave = {
  save: (values: AddressData) => void;
  isSaving: boolean;
  error: string | undefined;
  reset: () => void;
};

export type AddressEditorContentProps = AddressEditorProps & { saving: AddressSave };

export type DeliveryStatusMessageProps = {
  delivery: DeliveryStatus;
};

export type AddressLocationMapProps = {
  mapRef: RefObject<MapRef | null>;
  location: Coordinates | null;
  onLocationChange: (location: Coordinates) => void;
  delivery: DeliveryStatus;
};

export type AddressSelectionPanelProps = {
  location: Coordinates | null;
  formattedAddress: string | undefined;
  isAddressLoading: boolean;
  isAddressError: boolean;
  onAddressRetry: () => void;
  isLocating: boolean;
  locatingError: Error | null;
  onLocate: () => void;
  delivery: DeliveryStatus;
  source: AddressSource;
  onSuggestionSelect: (suggestion: AddressSuggestion) => void;
  onConfirm: () => void;
};

export type AddressDetailsFormProps = {
  form: UseFormReturn<AddressInput, unknown, AddressData>;
  mode: AddressEditorProps["mode"];
  // False when an edit opens, so the page doesn't jump past the map
  autoFocus: boolean;
  saving: AddressSave;
  cancelHref: string;
};
