import { boundarySchema } from "@/shared/_schemas/delivery-zone.schema";
import { z } from "zod";
import { toLatinDigits } from "@/shared/_schemas/admin-products.schema";
import type {
  AdminSettings,
  SettingsFormField,
  SettingsFormMessages,
} from "../_types/admin-settings.types";
import { getSettingsChanges } from "../_utils/admin-settings-form.utils";

// No line breaks or hidden control characters, PostgreSQL can't even save some of them
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((value) => value.isWellFormed() && !/\p{Cc}/u.test(value));

// For all the fields below: null clears the value, a missing one stays as it is.
// An empty text is saved as null too
const optionalText = (max: number) =>
  text(max)
    .transform((value) => value || null)
    .nullable()
    .optional();

const contactEmail = z
  .string()
  .trim()
  .toLowerCase()
  .transform((value) => value || null)
  .pipe(z.email().max(254).nullable())
  .nullable()
  .optional();

// A mobile, a landline or a short number like 19019. Spaces, dashes and brackets are taken out.
// Not the customers' rule, that one only allows Egyptian mobiles
const phoneNumber = z
  .string()
  .trim()
  .transform(toLatinDigits)
  .transform((value) => (value ? value.replace(/[\s()-]/g, "") : null))
  .pipe(z.string().regex(/^\+?\d{5,15}$/).nullable())
  .nullable()
  .optional();

const time = z
  .string()
  .trim()
  .transform(toLatinDigits)
  .pipe(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/))
  .nullable()
  .optional();

// Text, so no digit gets lost. Fits Decimal(12, 2), and is refused instead of rounded
const money = z
  .string()
  .trim()
  .transform(toLatinDigits)
  .pipe(z.string().regex(/^\d{1,10}(\.\d{1,2})?$/));

export const zoneUpdateSchema = z.strictObject({
  boundary: boundarySchema.optional(),
  id: z.string().min(1).max(128),
  expectedVersion: z.iso.datetime(),
  nameAr: text(100).min(1),
  nameEn: text(100).transform(value => value || null),
  deliveryFee: money,
  isActive: z.boolean(),
});

export type ZoneUpdate = z.output<typeof zoneUpdateSchema>;

// The database keeps 6 decimals, more would be rounded without telling anyone
const coordinate = (limit: number) =>
  z
    .number()
    .min(-limit)
    .max(limit)
    .refine((value) => Number(value.toFixed(6)) === value)
    .nullable()
    .optional();

const nameAr = text(100).min(1);

// Strict, so a request that also sends a currency, a timezone or an id is refused
export const updateSettingsSchema = z
  .strictObject({
    // The version the admin was looking at, null if there were no settings yet
    expectedVersion: z.iso.datetime({ precision: 3 }).nullable(),
    nameAr: nameAr.optional(),
    nameEn: optionalText(100),
    phoneNumber,
    contactEmail,
    addressAr: optionalText(500),
    addressEn: optionalText(500),
    automaticHours: z.boolean().optional(),
    isOpen: z.boolean().optional(),
    openingTime: time,
    closingTime: time,
    minimumOrderAmount: money.optional(),
    latitude: coordinate(90),
    longitude: coordinate(180),
    formattedAddress: optionalText(500),
    pricePerKm: money.nullable().optional(),
    minimumDeliveryFee: money.nullable().optional(),
    notifyNewOrders: z.boolean().optional(),
    notifyDeliveryOutcome: z.boolean().optional(),
  })
  .refine(
    (data) =>
      Object.entries(data).some(([key, value]) => key !== "expectedVersion" && value !== undefined),
    "Nothing to change",
  )
  // Half a location would mix the old place with the new one
  .refine(
    ({ latitude, longitude }) =>
      (latitude === undefined) === (longitude === undefined) &&
      (latitude === null) === (longitude === null),
    { path: ["longitude"] },
  );

// The first save makes the settings, and they can't exist without a name
export const newSettingsSchema = z.object({ nameAr });

// The next two are checked on what would be saved: the new values over the saved ones
export const savedHoursSchema = z
  .object({ automaticHours: z.boolean().optional(), openingTime: z.string().nullable(), closingTime: z.string().nullable() })
  .refine(({ automaticHours, openingTime }) => !automaticHours || !!openingTime, { path: ["openingTime"] })
  .refine(({ openingTime, closingTime }) => (openingTime === null) === (closingTime === null), {
    path: ["closingTime"],
  })
  // A closing time before the opening time is fine, it means the next day
  .refine(({ openingTime, closingTime }) => openingTime === null || openingTime !== closingTime, {
    path: ["closingTime"],
  });

export const savedLocationSchema = z
  .object({ hasLocation: z.boolean(), formattedAddress: z.string().nullable() })
  .refine(({ hasLocation, formattedAddress }) => hasLocation || formattedAddress === null, {
    path: ["formattedAddress"],
  });

export type SettingsUpdate = z.output<typeof updateSettingsSchema>;
export type SettingsChanges = Omit<SettingsUpdate, "expectedVersion">;

const fieldMessages = {
  nameAr: "name",
  nameEn: "name",
  contactEmail: "email",
  phoneNumber: "phone",
  addressAr: "address",
  addressEn: "address",
  openingTime: "time",
  closingTime: "time",
  minimumOrderAmount: "amount",
  pricePerKm: "amount",
  minimumDeliveryFee: "amount",
  automaticHours: "required",
  isOpen: "required",
  notifyNewOrders: "required",
  notifyDeliveryOutcome: "required",
  latitude: "location",
  longitude: "location",
  formattedAddress: "location",
} satisfies Record<SettingsFormField, keyof SettingsFormMessages>;

// Also for a field the server refused
export function getSettingsFieldMessage(
  name: SettingsFormField,
  value: unknown,
  messages: SettingsFormMessages,
) {
  const isMissing = value === "" && (name === "nameAr" || name === "minimumOrderAmount");
  return messages[isMissing ? "required" : fieldMessages[name]];
}

// The settings form. The rules are the API's own, above
export function buildSettingsFormSchema(opened: AdminSettings, messages: SettingsFormMessages) {
  return z
    .object({
      nameAr: z.string(),
      nameEn: z.string(),
      contactEmail: z.string(),
      phoneNumber: z.string(),
      addressAr: z.string(),
      addressEn: z.string(),
      automaticHours: z.boolean(),
      isOpen: z.boolean(),
      openingTime: z.string(),
      closingTime: z.string(),
      minimumOrderAmount: z.string(),
      pricePerKm: z.string(),
      minimumDeliveryFee: z.string(),
      notifyNewOrders: z.boolean(),
      notifyDeliveryOutcome: z.boolean(),
      latitude: z.number().nullable(),
      longitude: z.number().nullable(),
      formattedAddress: z.string(),
    })
    .superRefine((values, context) => {
      const changes = getSettingsChanges(values, opened);
      // The first save always needs a name, changed or not
      const sent = opened.isConfigured ? changes : { nameAr: values.nameAr.trim(), ...changes };

      // Only what will be sent is checked, so an old saved value can't block the rest
      for (const [key, value] of Object.entries(sent)) {
        const name = key as SettingsFormField;
        if (updateSettingsSchema.shape[name].safeParse(value).success) continue;
        const message = getSettingsFieldMessage(name, value, messages);
        context.addIssue({ code: "custom", path: [name], message });
      }

      if (changes.automaticHours === undefined && changes.openingTime === undefined && changes.closingTime === undefined) return;
      const openingTime = values.openingTime || null;
      const closingTime = values.closingTime || null;
      if (savedHoursSchema.safeParse({ automaticHours: values.automaticHours, openingTime, closingTime }).success) return;
      context.addIssue({
        code: "custom",
        // Under the empty box, or under the closing time when both are the same
        path: [openingTime ? "closingTime" : "openingTime"],
        message: openingTime && closingTime ? messages.timesEqual : messages.timesPair,
      });
    });
}
