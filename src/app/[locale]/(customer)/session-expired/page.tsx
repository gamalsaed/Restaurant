import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { StatusPage } from "../_components/status-page";

export async function generateMetadata(): Promise<Metadata> {
    const t = await getTranslations("SessionExpired");
    return { title: t("metaTitle"), robots: { index: false } };
}

export default async function SessionExpiredPage() {
    const t = await getTranslations("SessionExpired");

    return (
        <StatusPage
            title={t("title")}
            description={t("description")}
            href="/sign-in"
            linkText={t("signIn")}
        />
    );
}
