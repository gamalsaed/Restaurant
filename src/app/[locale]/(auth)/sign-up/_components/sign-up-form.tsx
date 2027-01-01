'use client'

import { useTranslations } from "next-intl";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ErrorBox } from "@/shared/components/error-box";
import { ErrorField } from "@/shared/components/error-field";
import { Label } from "@/components/ui/label";
import {
    Card,
    CardHeader,
    CardTitle,
    CardDescription,
    CardContent,
} from "@/components/ui/card";

import { Link } from "@/i18n/navigation";

import { useForm, type SubmitHandler } from "react-hook-form"

import { createRegisterSchema, type RegisterSchemaType } from "../_schema/sign-up.schema";
import { zodResolver } from "@hookform/resolvers/zod"
import { useSignUp } from "../_hooks/use-sign-up";
export default function RegisterForm() {
    const t = useTranslations("Auth");
    const validation = useTranslations("Auth.signUp.validation");
    const { mutate, isPending, error } = useSignUp()
    const { register, handleSubmit, formState: { errors } } = useForm({
        resolver: zodResolver(createRegisterSchema(validation)),
    });
    const onSubmit: SubmitHandler<RegisterSchemaType> = async ({ name, email, password, phone, confirmPassword }) => {
        await mutate({ name, email, password, phone, confirmPassword })
    };


    return (
        <Card className="w-full gap-6 p-6 md:p-8">
            <CardHeader className="gap-4 p-0">
                <span className="text-sm font-semibold text-primary">
                    {t("customerAccount")}
                </span>

                <CardTitle className="text-[28px] leading-10.25 font-black md:text-[40px] md:leading-14.5">
                    <h1>{t("signUp.title")}</h1>
                </CardTitle>

                <CardDescription className="text-base md:text-lg">
                    {t("signUp.description")}
                </CardDescription>
            </CardHeader>

            <CardContent className="p-0">
                <form noValidate className="flex flex-col gap-5" onSubmit={handleSubmit(onSubmit)}>
                    <div className="flex flex-col gap-2">
                        <Label htmlFor="name" className="text-base">
                            {t("signUp.name")}
                        </Label>

                        <Input
                            inputSize="lg"
                            id="name"
                            {...register("name")}
                            isError={!!errors.name}
                            aria-describedby={errors.name?.message ? "name-error" : undefined}
                            type="text"
                            placeholder={t("signUp.namePlaceholder")}
                        />
                        <ErrorField id="name-error" error={errors.name} />
                    </div>

                    <div className="flex flex-col gap-2">
                        <Label htmlFor="phone" className="text-base">
                            {t("phone")}
                        </Label>

                        <Input
                            inputSize="lg"
                            id="phone"
                            {...register("phone")}
                            isError={!!errors.phone}
                            aria-describedby={errors.phone?.message ? "phone-error" : undefined}
                            type="tel"
                            placeholder="01X XXXX XXXX"
                            dir="ltr"
                        />
                        <ErrorField id="phone-error" error={errors.phone} />

                    </div>

                    <div className="flex flex-col gap-2">
                        <Label htmlFor="email" className="text-base">
                            {t("signUp.email")}
                        </Label>

                        <Input
                            inputSize="lg"
                            id="email"
                            {...register("email")}
                            isError={!!errors.email}
                            aria-describedby={errors.email?.message ? "email-error" : undefined}
                            type="email"
                            placeholder="name@example.com"
                            dir="ltr"
                        />
                        <ErrorField id="email-error" error={errors.email} />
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
                            type="password"
                            placeholder={t("signUp.passwordPlaceholder")}
                        />
                        <ErrorField id="password-error" error={errors.password} />
                    </div>

                    <div className="flex flex-col gap-2">
                        <Label
                            htmlFor="confirmPassword"
                            className="text-base"
                        >
                            {t("signUp.confirmPassword")}
                        </Label>

                        <Input
                            inputSize="lg"
                            id="confirmPassword"
                            {...register("confirmPassword")}
                            isError={!!errors.confirmPassword}
                            aria-describedby={errors.confirmPassword?.message ? "confirmPassword-error" : undefined}
                            type="password"
                            placeholder={t("signUp.confirmPasswordPlaceholder")}
                        />
                        <ErrorField id="confirmPassword-error" error={errors.confirmPassword} />
                    </div>

                    <ErrorBox error={error} />

                    <Button type="submit" loading={isPending} disabled={isPending} className="w-full">
                        {t("signUp.submit")}
                    </Button>
                </form>
            </CardContent>
            <Link href="/sign-in" className={buttonVariants({ variant: "link", className: "self-start" })}>
                {t("signUp.backToSignIn")}
            </Link>

            <p className="text-sm text-muted-foreground md:text-base">
                {t("browseHint")}
            </p>
        </Card>
    );
}
