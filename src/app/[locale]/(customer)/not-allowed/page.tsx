import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { StatusPage } from "../_components/status-page";
import { SwitchAccountButton } from "./_components/switch-account-button";

export async function generateMetadata(): Promise<Metadata> {
    const t = await getTranslations("NotAllowed");
    return { title: t("metaTitle"), robots: { index: false } };
}

export default async function NotAllowedPage() {
    const t = await getTranslations("NotAllowed");

    return (
        <StatusPage title={t("title")} description={t("description")}>
            <SwitchAccountButton />
        </StatusPage>
    );
}
