import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-clinet";
import type { SignInSchemaType } from "../_schema/sign-in.schema";

export function useSignIn() {
    const router = useRouter();
    const t = useTranslations("Auth.signIn");

    const { mutate, isPending, isError, error } = useMutation({
        mutationFn: async ({ email, password }: SignInSchemaType) => {
            const { data, error } = await authClient.signIn.email({ email, password });
            if (error) throw new Error(error.message?.trim() || t("serverError"));
            return data.user;
        },
        onSuccess: ({ role }) => {
            if (role !== "admin") return router.push("/");
            router.push("/admin");
            // Forget the customer pages the browser loaded before signing in
            router.refresh();
        },
    });

    return { mutate, isPending, isError, error: error?.message };
}
