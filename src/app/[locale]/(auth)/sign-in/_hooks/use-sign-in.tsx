import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-clinet";
import { isEmail, type SignInSchemaType } from "../_schema/sign-in.schema";

// A customer isn't here, they go to the home page
const homes: Record<string, string> = { admin: "/admin", driver: "/driver" };

export function useSignIn() {
    const router = useRouter();
    const t = useTranslations("Auth.signIn");

    const { mutate, isPending, isError, error } = useMutation({
        mutationFn: async ({ identifier, password }: SignInSchemaType) => {
            const { data, error } = isEmail(identifier)
                ? await authClient.signIn.email({ email: identifier, password })
                : await authClient.signIn.username({ username: identifier, password });
            if (error) throw new Error(error.message?.trim() || t("serverError"));
            // Both answers have the role, but the type of the username one leaves it out
            return "role" in data.user ? String(data.user.role) : "user";
        },
        onSuccess: (role) => {
            const home = homes[role];
            if (!home) return router.push("/");
            router.push(home);
            // Forget the customer pages the browser loaded before signing in
            router.refresh();
        },
    });

    return { mutate, isPending, isError, error: error?.message };
}
