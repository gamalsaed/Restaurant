import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { Suspense } from "react";
import { redirect } from "@/i18n/navigation";
import { auth } from "@/lib/auth";
import { AddAddress } from "./_components/add-address";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AddressPage");
  return { title: t("metaTitle") };
}

// An address belongs to an account, so guests sign in first
async function SignedInAddAddress() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect({ href: "/sign-in", locale: await getLocale() });

  return <AddAddress />;
}

export default async function AddNewAddressPage() {
  const t = await getTranslations("AddressPage");

  return (
    <div className="flex flex-col gap-4.5 px-4 py-6 md:gap-6 md:px-7 md:py-10 xl:px-18">
      <p className="text-xs leading-4.25 font-bold text-primary">{t("eyebrow")}</p>
      <h1 className="text-[28px] leading-10.25 font-bold md:text-[40px] md:leading-14.5">
        {t("title")}
      </h1>
      <p className="text-[15px] leading-5.5 text-muted-foreground">{t("description")}</p>

      <Suspense fallback={<div className="min-h-dvh" />}>
        <SignedInAddAddress />
      </Suspense>
    </div>
  );
}
