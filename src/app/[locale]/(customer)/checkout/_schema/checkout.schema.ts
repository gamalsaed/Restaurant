import type { useTranslations } from "next-intl";
import { z } from "zod";

type ValidationTranslator = ReturnType<typeof useTranslations<"CheckoutPage.validation">>;

export const createCheckoutSchema = (t: ValidationTranslator) =>
  z.object({
    addressId: z.string().min(1, t("addressRequired")),
    buildingNumber: z.string().trim().min(1, t("buildingRequired")),
    // A house has no floor or apartment, so these can stay empty
    floor: z.string().trim(),
    apartment: z.string().trim(),
    deliveryNotes: z.string().trim(),
    landmark: z.string().trim(),
  });

export type CheckoutSchemaType = z.infer<ReturnType<typeof createCheckoutSchema>>;
