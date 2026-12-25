import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-clinet";
import type { ResetPasswordSchemaType } from "../_schema/reset-password.schema";

export function useResetPassword(token: string) {
    const router = useRouter();
    const t = useTranslations("Auth.resetPassword");

    const { mutate, isPending, isSuccess, error } = useMutation({
        mutationFn: async ({ password }: ResetPasswordSchemaType) => {
            const { error } = await authClient.resetPassword({ newPassword: password, token });
            if (error) {
                throw new Error(error.code === "INVALID_TOKEN" ? t("invalidLink") : t("serverError"));
            }
        },
        onSuccess: () => {
            // replace, so Back doesn't return to a used reset link
            router.replace("/sign-in");
        },
    });

    return { mutate, isPending, isSuccess, error: error?.message };
}
