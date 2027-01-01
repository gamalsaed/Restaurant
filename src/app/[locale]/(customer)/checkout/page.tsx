import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { io } from "next/cache";
import { headers } from "next/headers";
import { Suspense } from "react";
import { getProducts } from "@/app/[locale]/(customer)/products/_services/product.service";
import { auth } from "@/lib/auth";
import { CheckoutContent } from "./_components/checkout-content";

export async function generateMetadata(): Promise<Metadata> {
    const t = await getTranslations("CheckoutPage");
    return { title: t("metaTitle") };
}

async function CheckoutSession() {
    // Better Auth uses the clock and random values, so wait for a real request
    await io();
    const session = await auth.api.getSession({ headers: await headers() });

    return <CheckoutContent products={await getProducts()} userId={session?.user.id} />;
}

export default async function CheckoutPage() {
    const t = await getTranslations("CheckoutPage");

    return (
        <div className="flex flex-col gap-4.5 px-4 py-6 md:gap-6 md:px-7 md:py-10 xl:px-18">
            <h1 className="text-[28px] leading-10.25 font-black md:text-[40px] md:leading-14.5">
                {t("title")}
            </h1>
            <p className="text-[15px] leading-5.5 text-muted-foreground">{t("description")}</p>

            {/* The title shows right away, only the form waits for the session */}
            <Suspense fallback={<div className="min-h-dvh" />}>
                <CheckoutSession />
            </Suspense>
        </div>
    );
}
