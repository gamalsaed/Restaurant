"use client";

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
import { useSignIn } from "../_hooks/use-sign-in";
import { createSignInSchema, type SignInSchemaType } from "../_schema/sign-in.schema";

export default function LoginForm() {
    const t = useTranslations("Auth");
    const validation = useTranslations("Auth.signIn.validation");
    const { mutate, isPending, error } = useSignIn();
    const { register, handleSubmit, formState: { errors } } = useForm({
        resolver: zodResolver(createSignInSchema(validation)),
    });
    const onSubmit: SubmitHandler<SignInSchemaType> = (data) => mutate(data);

    return (
        <Card className="w-full gap-6 p-6 md:p-8">
            <CardHeader className="gap-4 p-0">
                <span className="text-sm font-semibold text-primary">
                    {t("customerAccount")}
                </span>

                <CardTitle className="text-[28px] leading-10.25 font-black md:text-[40px] md:leading-14.5">
                    <h1>{t("signIn.title")}</h1>
                </CardTitle>

                <CardDescription className="text-base md:text-lg">
                    {t("signIn.description")}
                </CardDescription>
            </CardHeader>

            <CardContent className="p-0">
                <form noValidate className="flex flex-col gap-5" onSubmit={handleSubmit(onSubmit)}>
                    <div className="flex flex-col gap-2">
                        <Label htmlFor="identifier" className="text-base">
                            {t("signIn.identifier")}
                        </Label>

                        <Input
                            inputSize="lg"
                            id="identifier"
                            {...register("identifier")}
                            isError={!!errors.identifier}
                            aria-describedby={errors.identifier?.message ? "identifier-error" : undefined}
                            type="text"
                            autoComplete="username"
                            autoCapitalize="none"
                            spellCheck={false}
                            placeholder="name@example.com"
                            dir="ltr"
                        />
                        <ErrorField id="identifier-error" error={errors.identifier} />
                    </div>

                    <div className="flex flex-col gap-2">
                        <Label htmlFor="password" className="text-base">
                            {t("password")}
                        </Label>

                        <Input
                            inputSize="lg"
                            id="password"
                            {...register("password")}
                            isError={!!errors.password}
                            aria-describedby={errors.password?.message ? "password-error" : undefined}
                            autoComplete="current-password"
                            type="password"
                            placeholder="••••••••"
                            dir="ltr"
                        />
                        <ErrorField id="password-error" error={errors.password} />
                    </div>

                    <ErrorBox error={error} />

                    <Button type="submit" loading={isPending} disabled={isPending} className="w-full">
                        {t("signIn.submit")}
                    </Button>
                </form>
            </CardContent>

            <div className="flex flex-wrap items-center gap-2 md:gap-6">
                <Link href="/forget-password" className={buttonVariants({ variant: "link", className: "self-start" })}>
                    {t("signIn.forgotPassword")}
                </Link>
                <Link href="/sign-up" className={buttonVariants({ variant: "link", className: "self-start" })}>
                    {t("signIn.createAccount")}
                </Link>
            </div>

            <div className="flex flex-col gap-1 text-sm text-muted-foreground md:text-base">
                <p>{t("browseHint")}</p>
                <p>{t("signIn.driverHint")}</p>
            </div>
        </Card>
    );
}
