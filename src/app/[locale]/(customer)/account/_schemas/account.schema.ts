import type { useTranslations } from "next-intl";
import { z } from "zod";

type ValidationTranslator = ReturnType<typeof useTranslations<"AccountPage.validation">>;

export const createProfileSchema = (t: ValidationTranslator) =>
  z.object({
    name: z.string().trim().min(3, t("nameTooShort")),
    phoneNumber: z
      .string()
      .trim()
      .regex(/^01[0125][0-9]{8}$/, t("phoneInvalid")),
  });

export type ProfileSchemaType = z.infer<ReturnType<typeof createProfileSchema>>;
