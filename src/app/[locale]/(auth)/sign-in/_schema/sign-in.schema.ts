import type { useTranslations } from "next-intl";
import { z } from "zod";

type ValidationTranslator = ReturnType<typeof useTranslations<"Auth.signIn.validation">>;

export const createSignInSchema = (t: ValidationTranslator) => z.object({
    email: z.string().trim().min(1, t("emailRequired")).pipe(z.email(t("emailInvalid"))),
    password: z.string().min(1, t("passwordRequired")),
});

export type SignInSchemaType = z.infer<ReturnType<typeof createSignInSchema>>;
