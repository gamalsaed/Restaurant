"use client";

import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-clinet";
import { ErrorBox } from "@/shared/components/error-box";

export function SwitchAccountButton() {
    const t = useTranslations("NotAllowed");
    const router = useRouter();

    // Sign out first, the sign-in page sends signed-in users to the home page
    const { mutate: switchAccount, isPending, error } = useMutation({
        mutationFn: async () => {
            const { error } = await authClient.signOut();
            if (error) throw new Error(t("error"));
        },
        onSuccess: () => {
            router.push("/sign-in");
            router.refresh();
        },
    });

    return (
        <>
            <Button type="button" loading={isPending} disabled={isPending} onClick={() => switchAccount()}>
                {t("switchAccount")}
            </Button>
            <ErrorBox error={error?.message} />
        </>
    );
}
