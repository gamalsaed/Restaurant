import { z } from "zod";

// Each form passes its own translated messages, the rules stay the same everywhere
type AddressMessages = {
  labelRequired?: string;
  addressRequired?: string;
  locationRequired?: string;
  tooLong?: (max: number) => string;
};

export function buildAddressSchema(messages: AddressMessages = {}) {
  const text = (max: number) => z.string().trim().max(max, messages.tooLong?.(max));
  // An empty text is saved as null. A missing one stays undefined, so an update doesn't erase it
  const optionalText = (max: number) =>
    text(max)
      .transform((value) => value || null)
      .nullish();

  // Unknown keys like customerId or zoneId are dropped
  return z.object({
    label: text(50).min(1, messages.labelRequired),
    formattedAddress: text(500).min(1, messages.addressRequired),
    latitude: z.number(messages.locationRequired).min(-90).max(90),
    longitude: z.number(messages.locationRequired).min(-180).max(180),
    buildingNumber: optionalText(200),
    floor: optionalText(200),
    apartment: optionalText(200),
    landmark: optionalText(200),
    deliveryNotes: optionalText(300),
  });
}

export const addressSchema = buildAddressSchema();

export const addressChangesSchema = addressSchema
  .partial()
  .refine((data) => Object.values(data).some((value) => value !== undefined))
  // Half a location would mix the old place with the new one
  .refine((data) => (data.latitude === undefined) === (data.longitude === undefined));

export const addressIdSchema = z.string().min(1);

// Where the customer adds the address from. Checkout needs a place we deliver to
export const addressSourceSchema = z.enum(["account", "checkout"]);

export type AddressSource = z.infer<typeof addressSourceSchema>;

export type AddressInput = z.input<typeof addressSchema>;
export type AddressData = z.output<typeof addressSchema>;
export type AddressChanges = z.output<typeof addressChangesSchema>;
