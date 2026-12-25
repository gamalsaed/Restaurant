import type { useTranslations } from "next-intl";
import { z } from "zod";

type ValidationTranslator = ReturnType<typeof useTranslations<"Auth.resetPassword.validation">>;

export const createResetPasswordSchema = (t: ValidationTranslator) => z
    .object({
        password: z
            .string()
            .min(8, t("passwordTooShort"))
            .max(128, t("passwordTooLong")),

        confirmPassword: z
            .string()
            .min(1, t("confirmPasswordRequired")),
    })
    .refine((data) => data.password === data.confirmPassword, {
        message: t("passwordMismatch"),
        path: ["confirmPassword"],
    });

export type ResetPasswordSchemaType = z.infer<ReturnType<typeof createResetPasswordSchema>>;
