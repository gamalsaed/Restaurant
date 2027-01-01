import type { z } from "zod";
import type { SettingsUpdate, updateSettingsSchema } from "../_schemas/admin-settings.schema";

export type AdminZone = {
  id: string;
  nameAr: string;
  nameEn: string | null;
  deliveryFee: string;
  isActive: boolean;
  boundary: string;
  hasBoundary: boolean;
  expectedVersion: string;
};

export type ConfiguredSettings = {
  isConfigured: true;
  nameAr: string;
  nameEn: string | null;
  phoneNumber: string | null;
  contactEmail: string | null;
  addressAr: string | null;
  addressEn: string | null;
  currency: string;
  timezone: string;
  automaticHours: boolean;
  isOpen: boolean;
  // "HH:mm" in the restaurant's timezone
  openingTime: string | null;
  closingTime: string | null;
  // Money is text like "30.00"
  minimumOrderAmount: string;
  latitude: number | null;
  longitude: number | null;
  formattedAddress: string | null;
  pricePerKm: string | null;
  minimumDeliveryFee: string | null;
  notifyNewOrders: boolean;
  notifyDeliveryOutcome: boolean;
  // Send it back as expectedVersion
  version: string;
};

// Nothing was saved yet. Its version is what the first save sends
export type UnconfiguredSettings = { isConfigured: false; version: null };

export type AdminSettings = ConfiguredSettings | UnconfiguredSettings;

export type AdminSettingsResponse = { success: true; data: AdminSettings };

export type AdminSettingsUpdateResponse = { success: true; data: ConfiguredSettings };

export type AdminSettingsErrorResponse = {
  error: string;
  // Only with a 400: what is wrong with each field
  fields?: Partial<Record<keyof SettingsUpdate, string[]>>;
  // Only with a 409
  code?: "SETTINGS_CHANGED";
};

// What PATCH takes, before the server cleans it up
export type UpdateSettingsRequest = z.input<typeof updateSettingsSchema>;

// What the settings page lets the admin change, the way the inputs hold it
export type SettingsFormValues = {
  nameAr: string;
  nameEn: string;
  contactEmail: string;
  phoneNumber: string;
  addressAr: string;
  addressEn: string;
  automaticHours: boolean;
  isOpen: boolean;
  openingTime: string;
  closingTime: string;
  minimumOrderAmount: string;
  pricePerKm: string;
  minimumDeliveryFee: string;
  notifyNewOrders: boolean;
  notifyDeliveryOutcome: boolean;
  // The place on the map. null and "" when there is none
  latitude: number | null;
  longitude: number | null;
  formattedAddress: string;
};

// These three are saved together
export type LocationField = "latitude" | "longitude" | "formattedAddress";

export type SettingsFormField = keyof SettingsFormValues;

export type SettingsFormChanges = Partial<Pick<UpdateSettingsRequest, SettingsFormField>>;

// Translated, one for each way a field can be wrong
export type SettingsFormMessages = {
  required: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  time: string;
  amount: string;
  timesPair: string;
  timesEqual: string;
  location: string;
};
