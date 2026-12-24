import type { useTranslations } from "next-intl";
import { z } from "zod";

type ValidationTranslator = ReturnType<typeof useTranslations<"Auth.forgetPassword.validation">>;

export const createForgetPasswordSchema = (t: ValidationTranslator) => z.object({
    email: z.string().trim().min(1, t("emailRequired")).pipe(z.email(t("emailInvalid"))),
});

export type ForgetPasswordSchemaType = z.infer<ReturnType<typeof createForgetPasswordSchema>>;
