import { useMutation } from "@tanstack/react-query";
import { authClient } from "@/lib/auth-clinet";
import { type RegisterSchemaType } from "../_schema/sign-up.schema";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

export function useSignUp() {
    // Router
    const router = useRouter()
    // Translation
    const t = useTranslations("Auth.signUp");
    // Mutation
    const { isPending, isError, mutate, error } = useMutation({
        mutationFn: async ({ email, password, name, phone }: RegisterSchemaType) => {
            const { error } = await authClient.signUp.email({ email, password, name, phoneNumber: phone });
            if (error) throw new Error(error.message?.trim() || t("serverError"));
        },
        // Success Case
        onSuccess: () => {
            router.push("/")
        },
    })
    return { isPending, isError, mutate, error: error?.message }
}
