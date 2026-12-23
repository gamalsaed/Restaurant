import type { useTranslations } from "next-intl";
import { z } from "zod";

type ValidationTranslator = ReturnType<typeof useTranslations<"Auth.signUp.validation">>;

export const createRegisterSchema = (t: ValidationTranslator) => z
    .object({
        name: z
            .string()
            .trim()
            .min(1, t("nameRequired"))
            .min(3, t("nameTooShort")),

        phone: z
            .string()
            .trim()
            .min(1, t("phoneRequired"))
            .regex(/^01[0125][0-9]{8}$/, t("phoneInvalid")),

        email: z
            .string()
            .trim()
            .min(1, t("emailRequired"))
            .email(t("emailInvalid")),

        password: z
            .string()
            .min(8, t("passwordTooShort")),

        confirmPassword: z
            .string()
            .min(1, t("confirmPasswordRequired")),
    })
    .refine((data) => data.password === data.confirmPassword, {
        message: t("passwordMismatch"),
        path: ["confirmPassword"],
    });

export type RegisterSchemaType = z.infer<ReturnType<typeof createRegisterSchema>>;
