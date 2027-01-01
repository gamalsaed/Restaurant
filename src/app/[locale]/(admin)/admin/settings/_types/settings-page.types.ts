import type { RefObject } from "react";
import type { MapRef } from "react-map-gl/maplibre";
import type {
  AdminSettings,
  LocationField,
  SettingsFormField,
} from "@/features/admin-settings/_types/admin-settings.types";
import type { PaymentMethod } from "@/generated/prisma/enums";
import type { Coordinates } from "@/shared/_types/delivery-zone.types";

export type DeliveryInfo = {
  zones: { id: string; nameAr: string; nameEn: string | null }[];
  paymentMethods: PaymentMethod[];
};

export type SettingsViewProps = {
  userId: string;
  // What a restaurant with nothing saved yet will get
  defaults: { currency: string; timeZone: string };
  delivery: DeliveryInfo;
};

export type SettingsFormProps = SettingsViewProps & {
  // What the server has now, which can be newer than what the form was filled from
  latest: AdminSettings;
  hasRefreshError: boolean;
  onReload: () => Promise<AdminSettings | undefined>;
};

export type RestaurantInfoCardProps = {
  currency: string;
  timeZone: string;
  isSaving: boolean;
};

export type OperationsCardProps = {
  opened: AdminSettings;
  // The newest saved copy, which is what customers are charged by
  saved: AdminSettings;
  currency: string;
  delivery: DeliveryInfo;
  isSaving: boolean;
};

// The switches and the map are not typed into
export type TextFieldName = Exclude<
  SettingsFormField,
  "automaticHours" | "isOpen" | "notifyNewOrders" | "notifyDeliveryOutcome" | LocationField
>;

export type TextFieldProps = Omit<React.ComponentProps<"input">, "name"> & {
  name: TextFieldName;
  label: string;
  hint?: string;
  // Checked again when this one changes, for errors that depend on both
  pairedWith?: TextFieldName;
  isSaving: boolean;
};

export type MoneyFieldProps = {
  name: "minimumOrderAmount" | "pricePerKm" | "minimumDeliveryFee";
  label: string;
  currency: string;
  hint?: string;
  isSaving: boolean;
};

export type LocationCardProps = {
  opened: AdminSettings;
  isSaving: boolean;
};

export type LocationMapProps = {
  mapRef: RefObject<MapRef | null>;
  location: Coordinates | null;
  disabled: boolean;
  onSelect: (location: Coordinates) => void;
};
