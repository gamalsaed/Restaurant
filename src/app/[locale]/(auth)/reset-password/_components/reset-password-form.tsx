"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useSearchParams } from "next/navigation";
import { useForm, type SubmitHandler } from "react-hook-form";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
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
import { useResetPassword } from "../_hooks/use-reset-password";
import { createResetPasswordSchema, type ResetPasswordSchemaType } from "../_schema/reset-password.schema";

export default function ResetPasswordForm() {
    const t = useTranslations("Auth");
    const validation = useTranslations("Auth.resetPassword.validation");
    // Better Auth sends ?error=INVALID_TOKEN instead of a token when the link is expired
    const token = useSearchParams().get("token") ?? "";
    const { mutate, isPending, isSuccess, error } = useResetPassword(token);
    const { register, handleSubmit, formState: { errors } } = useForm({
        resolver: zodResolver(createResetPasswordSchema(validation)),
    });
    const onSubmit: SubmitHandler<ResetPasswordSchemaType> = (data) => mutate(data);

    return (
        <Card className="w-full gap-6 p-6 md:p-8">
            <CardHeader className="gap-4 p-0">
                <span className="text-sm font-semibold text-primary">
                    {t("customerAccount")}
                </span>

                <CardTitle className="text-3xl font-bold md:text-5xl">
                    {t("resetPassword.title")}
                </CardTitle>

                <CardDescription className="text-base md:text-lg">
                    {t("resetPassword.description")}
                </CardDescription>
            </CardHeader>

            <CardContent className="p-0">
                {!token && <ErrorBox error={t("resetPassword.invalidLink")} />}

                {isSuccess && (
                    <p role="status" className="text-base">
                        {t("resetPassword.success")}
                    </p>
                )}

                {token && !isSuccess && (
                    <form noValidate className="flex flex-col gap-5" onSubmit={handleSubmit(onSubmit)}>
                        <div className="flex flex-col gap-2">
                            <Label htmlFor="password" className="text-base">
                                {t("resetPassword.password")}
                            </Label>

                            <Input
                                id="password"
                                {...register("password")}
                                isError={!!errors.password}
                                aria-describedby={errors.password?.message ? "password-error" : undefined}
                                type="password"
                                autoComplete="new-password"
                                placeholder={t("resetPassword.passwordPlaceholder")}
                            />
                            <ErrorField id="password-error" error={errors.password} />
                        </div>

                        <div className="flex flex-col gap-2">
                            <Label htmlFor="confirmPassword" className="text-base">
                                {t("resetPassword.confirmPassword")}
                            </Label>

                            <Input
                                id="confirmPassword"
                                {...register("confirmPassword")}
                                isError={!!errors.confirmPassword}
                                aria-describedby={errors.confirmPassword?.message ? "confirmPassword-error" : undefined}
                                type="password"
                                autoComplete="new-password"
                                placeholder={t("resetPassword.confirmPasswordPlaceholder")}
                            />
                            <ErrorField id="confirmPassword-error" error={errors.confirmPassword} />
                        </div>

                        <ErrorBox error={error} />

                        <Button type="submit" loading={isPending} disabled={isPending} className="w-full">
                            {t("resetPassword.submit")}
                        </Button>
                    </form>
                )}
            </CardContent>

            <div className="flex flex-wrap items-center gap-2 md:gap-6">
                {!isSuccess && (
                    <Link href="/forget-password">
                        <Button type="button" variant="link">
                            {t("resetPassword.requestNewLink")}
                        </Button>
                    </Link>
                )}
                <Link href="/sign-in">
                    <Button type="button" variant="link">
                        {t("resetPassword.backToSignIn")}
                    </Button>
                </Link>
            </div>

            <p className="text-sm text-muted-foreground md:text-base">
                {t("browseHint")}
            </p>
        </Card>
    );
}
