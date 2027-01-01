import type {
  AdminSettings,
  LocationField,
  SettingsFormChanges,
  SettingsFormField,
  SettingsFormValues,
} from "../_types/admin-settings.types";

// The same as the database's defaults, for a restaurant with nothing saved yet
const newSettings: SettingsFormValues = {
  nameAr: "",
  nameEn: "",
  contactEmail: "",
  phoneNumber: "",
  addressAr: "",
  addressEn: "",
  automaticHours: false,
  isOpen: true,
  openingTime: "",
  closingTime: "",
  minimumOrderAmount: "0.00",
  pricePerKm: "",
  minimumDeliveryFee: "",
  notifyNewOrders: true,
  notifyDeliveryOutcome: true,
  latitude: null,
  longitude: null,
  formattedAddress: "",
};

export function toFormValues(settings: AdminSettings): SettingsFormValues {
  if (!settings.isConfigured) return newSettings;
  return {
    nameAr: settings.nameAr,
    nameEn: settings.nameEn ?? "",
    contactEmail: settings.contactEmail ?? "",
    phoneNumber: settings.phoneNumber ?? "",
    addressAr: settings.addressAr ?? "",
    addressEn: settings.addressEn ?? "",
    automaticHours: settings.automaticHours ?? false,
    isOpen: settings.isOpen,
    openingTime: settings.openingTime ?? "",
    closingTime: settings.closingTime ?? "",
    minimumOrderAmount: settings.minimumOrderAmount,
    pricePerKm: settings.pricePerKm ?? "",
    minimumDeliveryFee: settings.minimumDeliveryFee ?? "",
    notifyNewOrders: settings.notifyNewOrders,
    notifyDeliveryOutcome: settings.notifyDeliveryOutcome,
    latitude: settings.latitude,
    longitude: settings.longitude,
    formattedAddress: settings.formattedAddress ?? "",
  };
}

// For these an empty box means "clear it". The name and the minimum order can't be cleared
const clearable: SettingsFormField[] = [
  "nameEn",
  "contactEmail",
  "phoneNumber",
  "addressAr",
  "addressEn",
  "openingTime",
  "closingTime",
  "pricePerKm",
  "minimumDeliveryFee",
];

const isLocationField = (name: SettingsFormField): name is LocationField =>
  name === "latitude" || name === "longitude" || name === "formattedAddress";

// The API only takes both coordinates together. The address is only sent along with a new place
function getLocationChanges(
  { latitude, longitude, formattedAddress }: SettingsFormValues,
  saved: SettingsFormValues,
): SettingsFormChanges {
  if (latitude === saved.latitude && longitude === saved.longitude) return {};
  return { latitude, longitude, formattedAddress: formattedAddress.trim() || null };
}

// The same rule the server prices by. 0 is a real value, so only null means missing
export function isDistancePricingConfigured(settings: AdminSettings) {
  if (!settings.isConfigured) return false;
  const { latitude, longitude, pricePerKm, minimumDeliveryFee } = settings;
  return [latitude, longitude, pricePerKm, minimumDeliveryFee].every((value) => value !== null);
}

// Only what is different from the copy the form was opened with, ready to send
export function getSettingsChanges(
  values: SettingsFormValues,
  opened: AdminSettings,
): SettingsFormChanges {
  const saved = toFormValues(opened);
  const changes = (Object.keys(saved) as SettingsFormField[]).flatMap<[SettingsFormField, string | boolean | null]>((name) => {
    // The location is compared as one thing, on its own
    if (isLocationField(name)) return [];
    const [value, before] = [values[name], saved[name]];
    if (typeof value !== "string") return value === before ? [] : [[name, value]];

    const sent = value.trim();
    if (sent === String(before).trim()) return [];
    return [[name, sent === "" && clearable.includes(name) ? null : sent]];
  });
  return { ...Object.fromEntries(changes), ...getLocationChanges(values, saved) };
}
