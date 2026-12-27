import type { useTranslations } from "next-intl";
import { z } from "zod";

type ValidationTranslator = ReturnType<
  typeof useTranslations<"AccountPage.addresses.validation">
>;

export const createAddressSchema = (t: ValidationTranslator) => {
  // An empty optional field is saved as null
  const optional = (max: number) =>
    z
      .string()
      .trim()
      .max(max, t("tooLong", { max }))
      .nullable()
      .transform((value) => value || null);

  return z.object({
    label: z.string().trim().min(1, t("labelRequired")).max(40, t("tooLong", { max: 40 })),
    latitude: z.number(t("locationRequired")).min(-90).max(90),
    longitude: z.number(t("locationRequired")).min(-180).max(180),
    formattedAddress: z
      .string()
      .trim()
      .min(5, t("addressTooShort"))
      .max(300, t("tooLong", { max: 300 })),
    buildingNumber: optional(20),
    floor: optional(20),
    apartment: optional(20),
    landmark: optional(150),
    deliveryNotes: optional(300),
  });
};

export type AddressSchemaType = z.infer<ReturnType<typeof createAddressSchema>>;
