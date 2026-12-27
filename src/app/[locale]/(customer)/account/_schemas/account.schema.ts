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

export const createPasswordSchema = (t: ValidationTranslator) =>
  z
    .object({
      currentPassword: z.string().min(1, t("currentPasswordRequired")),
      newPassword: z
        .string()
        .min(8, t("passwordTooShort"))
        .max(128, t("passwordTooLong")),
      confirmPassword: z.string().min(1, t("confirmPasswordRequired")),
    })
    .refine((data) => data.newPassword === data.confirmPassword, {
      message: t("passwordMismatch"),
      path: ["confirmPassword"],
    });

export type ProfileSchemaType = z.infer<ReturnType<typeof createProfileSchema>>;
export type PasswordSchemaType = z.infer<ReturnType<typeof createPasswordSchema>>;
