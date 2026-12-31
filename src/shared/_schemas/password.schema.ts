import type { useTranslations } from "next-intl";
import { z } from "zod";

type ValidationTranslator = ReturnType<typeof useTranslations<"AccountPage.validation">>;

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

export type PasswordSchemaType = z.infer<ReturnType<typeof createPasswordSchema>>;
