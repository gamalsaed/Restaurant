"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ErrorBox } from "@/shared/components/error-box";
import { useForgetPassword } from "../_hooks/use-forget-password";

type ResendEmailProps = {
    email: string;
    resendAt: number;
    onSent: (email: string) => void;
};

const getSecondsLeft = (resendAt: number) =>
    Math.max(0, Math.ceil((resendAt - Date.now()) / 1000));

export function ResendEmail({ email, resendAt, onSent }: ResendEmailProps) {
    const t = useTranslations("Auth.forgetPassword");
    const [secondsLeft, setSecondsLeft] = useState(() => getSecondsLeft(resendAt));
    const { mutate, isPending, error } = useForgetPassword();

    useEffect(() => {
        const timer = setInterval(() => {
            const left = getSecondsLeft(resendAt);
            setSecondsLeft(left);
            if (left === 0) clearInterval(timer);
        }, 1000);
        return () => clearInterval(timer);
    }, [resendAt]);

    return (
        <div className="flex flex-col gap-5">
            <p role="status" className="text-base">
                {t("success")}
            </p>

            <ErrorBox error={error} />

            <Button
                type="button"
                loading={isPending}
                disabled={isPending || secondsLeft > 0}
                className="w-full"
                onClick={() => mutate({ email }, { onSuccess: () => onSent(email) })}
            >
                {secondsLeft > 0 ? t("resendIn", { seconds: secondsLeft }) : t("resend")}
            </Button>
        </div>
    );
}
