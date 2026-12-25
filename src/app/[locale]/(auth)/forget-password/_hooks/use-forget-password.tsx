import { useMutation } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { getPathname } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-clinet";

import type { ForgetPasswordSchemaType } from "../_schema/forget-password.schema";

export function useForgetPassword() {
    const locale = useLocale();
    const t = useTranslations("Auth.forgetPassword");

    const { mutate, isPending, error } = useMutation({
        mutationFn: async ({ email }: ForgetPasswordSchemaType) => {
            const response = await fetch("/api/check-email", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email }),
            });
            if (!response.ok) throw new Error(t("serverError"));

            const { exists } = await response.json();
            if (!exists) throw new Error(t("emailNotFound"));

            const { error } = await authClient.requestPasswordReset({
                email,
                redirectTo: getPathname({ href: "/reset-password", locale }),
            });
            if (error) throw new Error(t("serverError"));
        },
    });

    return { mutate, isPending, error: error?.message };
}


