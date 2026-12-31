import type { useTranslations } from "next-intl";
import { z } from "zod";

type ValidationTranslator = ReturnType<typeof useTranslations<"Auth.signIn.validation">>;

// A username never has @ in it, so that is enough to tell the two apart
export const isEmail = (identifier: string) => identifier.includes("@");

// The username rule is Better Auth's own
const isIdentifier = (value: string) =>
    isEmail(value) ? z.email().safeParse(value).success : /^[a-zA-Z0-9_.]{3,30}$/.test(value);

export const createSignInSchema = (t: ValidationTranslator) => z.object({
    identifier: z.string().trim()
        // Stops here, so an empty field gets only this message
        .min(1, { error: t("identifierRequired"), abort: true })
        .refine(isIdentifier, t("identifierInvalid")),
    password: z.string().min(1, t("passwordRequired")),
});

export type SignInSchemaType = z.infer<ReturnType<typeof createSignInSchema>>;
