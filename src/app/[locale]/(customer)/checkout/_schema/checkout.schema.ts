import type { useTranslations } from "next-intl";
import { z } from "zod";

type ValidationTranslator = ReturnType<typeof useTranslations<"CheckoutPage.validation">>;

export const createCheckoutSchema = (t: ValidationTranslator) => {
  // Same limits as the server
  const text = (max: number) => z.string().trim().max(max, t("tooLong", { max }));

  return z.object({
    addressId: z.string().min(1, t("addressRequired")),
    buildingNumber: text(200).min(1, t("buildingRequired")),
    // A house has no floor or apartment, so these can stay empty
    floor: text(200),
    apartment: text(200),
    deliveryNotes: text(300),
    landmark: text(200),
  });
};

export type CheckoutSchemaType = z.infer<ReturnType<typeof createCheckoutSchema>>;
