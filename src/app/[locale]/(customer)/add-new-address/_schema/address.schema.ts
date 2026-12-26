import type { useTranslations } from "next-intl";
import { z } from "zod";

type ValidationTranslator = ReturnType<typeof useTranslations<"AddressPage.validation">>;

export const createAddressSchema = (t: ValidationTranslator) => {
  const optionalText = z.string().trim().max(200, t("tooLong"));

  return z.object({
    // z.number() already refuses NaN and Infinity
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    formattedAddress: z.string().trim().min(1, t("addressRequired")).max(500, t("tooLong")),
    label: z.string().trim().min(1, t("labelRequired")).max(50, t("tooLong")),
    buildingNumber: optionalText,
    floor: optionalText,
    apartment: optionalText,
    landmark: optionalText,
    deliveryNotes: optionalText,
  });
};

export type AddressSchemaType = z.infer<ReturnType<typeof createAddressSchema>>;

const position = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]);

const ring = z
  .array(position)
  .min(4)
  .refine((points) => {
    const [first, last] = [points[0], points[points.length - 1]];
    return first[0] === last[0] && first[1] === last[1];
  });

const polygon = z.array(ring).min(1);

// GeoJSON, so every point is [longitude, latitude]
export const boundarySchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("Polygon"), coordinates: polygon }),
  z.object({ type: z.literal("MultiPolygon"), coordinates: z.array(polygon).min(1) }),
]);
