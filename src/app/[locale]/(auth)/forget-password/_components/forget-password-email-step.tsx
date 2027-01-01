"use client";

import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, type SubmitHandler } from "react-hook-form";
import { useTranslations } from "next-intl";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Card,
    CardHeader,
    CardTitle,
    CardDescription,
    CardContent,
} from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { ErrorBox } from "@/shared/components/error-box";
import { ErrorField } from "@/shared/components/error-field";
import { useForgetPassword } from "../_hooks/use-forget-password";
import { ResendEmail } from "./resend-email";
import { createForgetPasswordSchema, type ForgetPasswordSchemaType } from "../_schema/forget-password.schema";

const STORAGE_KEY = "password-reset-sent";
const RESEND_DELAY = 60 * 1000;

type SentEmail = { email: string; resendAt: number };

function saveSent(email: string): SentEmail {
    const sent = { email, resendAt: Date.now() + RESEND_DELAY };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sent));
    return sent;
}

function readSent(): SentEmail | null {
    const saved: SentEmail | null = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (saved && saved.resendAt > Date.now()) return saved;

    localStorage.removeItem(STORAGE_KEY);
    return null;
}

export default function ForgetPasswordEmailStep() {
    const t = useTranslations("Auth");
    const validation = useTranslations("Auth.forgetPassword.validation");
    const [sent, setSent] = useState<SentEmail | null>(null);
    const { mutate, isPending, error } = useForgetPassword();
    const { register, handleSubmit, formState: { errors } } = useForm({
        resolver: zodResolver(createForgetPasswordSchema(validation)),
    });

    // Pick the countdown back up after a refresh
    useEffect(() => {
        // The server can't read localStorage, so this has to wait until the page loads
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setSent(readSent());
    }, []);

    const handleSent = (email: string) => setSent(saveSent(email));

    const onSubmit: SubmitHandler<ForgetPasswordSchemaType> = (data) =>
        mutate(data, { onSuccess: () => handleSent(data.email) });

    return (
        <Card className="w-full gap-6 p-6 md:p-8">
            <CardHeader className="gap-4 p-0">
                <span className="text-sm font-semibold text-primary">
                    {t("customerAccount")}
                </span>

                <CardTitle className="text-[28px] leading-10.25 font-black md:text-[40px] md:leading-14.5">
                    <h1>{t("forgetPassword.title")}</h1>
                </CardTitle>

                <CardDescription className="text-base md:text-lg">
                    {t("forgetPassword.description")}
                </CardDescription>
            </CardHeader>

            <CardContent className="p-0">
                {sent ? (
                    <ResendEmail key={sent.resendAt} {...sent} onSent={handleSent} />
                ) : (
                    <form noValidate className="flex flex-col gap-5" onSubmit={handleSubmit(onSubmit)}>
                        <div className="flex flex-col gap-2">
                            <Label htmlFor="email" className="text-base">
                                {t("forgetPassword.email")}
                            </Label>

                            <Input
                                id="email"
                                {...register("email")}
                                isError={!!errors.email}
                                aria-describedby={errors.email?.message ? "email-error" : undefined}
                                type="email"
                                autoComplete="email"
                                placeholder="name@example.com"
                                dir="ltr"
                            />
                            <ErrorField id="email-error" error={errors.email} />
                        </div>

                        <ErrorBox error={error} />

                        <Button type="submit" loading={isPending} disabled={isPending} className="w-full">
                            {t("forgetPassword.submit")}
                        </Button>
                    </form>
                )}
            </CardContent>

            <Link href="/sign-in" className={buttonVariants({ variant: "link", className: "self-start" })}>
                {t("forgetPassword.backToSignIn")}
            </Link>

            <p className="text-sm text-muted-foreground md:text-base">
                {t("browseHint")}
            </p>
        </Card>
    );
}
