import type { UseFormReturn } from "react-hook-form";
import type { DeliveryZone } from "@/generated/prisma/client";
import type { AddressSchemaType } from "../_schema/address.schema";
import type { AddressDetails, AddressSuggestion } from "./geocoding.types";
import type { Coordinates } from "./map.types";

export type DeliveryZoneOption = Pick<DeliveryZone, "id" | "nameAr" | "nameEn"> & {
  deliveryFee: number;
  // Raw JSON from the database, checked before it is used
  boundary: unknown;
};

export type ZoneCheck =
  | { status: "available"; zone: DeliveryZoneOption }
  // unconfigured: no zone has a usable boundary. ambiguous: more than one zone covers the place
  | { status: "unconfigured" | "outside" | "ambiguous" };

export type DeliveryStatus = ZoneCheck | { status: "idle" | "loading" | "error" };

export type CreateAddressError =
  | "unauthorized"
  | "invalid"
  | "server"
  | Exclude<ZoneCheck["status"], "available">;

export type CreateAddressResult = { error: CreateAddressError | null };

export type DeliveryStatusMessageProps = {
  delivery: DeliveryStatus;
};

export type AddressSelectionPanelProps = {
  location: Coordinates | null;
  address: AddressDetails | null | undefined;
  isAddressLoading: boolean;
  isAddressError: boolean;
  onAddressRetry: () => void;
  delivery: DeliveryStatus;
  onLocationSelect: (location: Coordinates) => void;
  onSuggestionSelect: (suggestion: AddressSuggestion) => void;
  onConfirm: () => void;
};

export type AddressDetailsFormProps = {
  form: UseFormReturn<AddressSchemaType>;
  onSaved: () => void;
};
