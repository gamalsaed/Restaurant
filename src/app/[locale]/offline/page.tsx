import type { Metadata } from "next";
import { WifiOff } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import {
    Empty,
    EmptyContent,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from "@/components/ui/empty";

export async function generateMetadata(): Promise<Metadata> {
    const t = await getTranslations("OfflinePage");
    return { title: t("title"), robots: { index: false } };
}

// public/sw.js saves this page in the browser and shows it when there is no internet
export default async function OfflinePage() {
    const t = await getTranslations("OfflinePage");

    return (
        <main className="mx-auto flex min-h-dvh max-w-2xl items-center px-4 py-10">
            <Empty>
                <EmptyHeader>
                    <EmptyMedia variant="icon">
                        <WifiOff aria-hidden="true" />
                    </EmptyMedia>
                    <EmptyTitle>
                        <h1>{t("title")}</h1>
                    </EmptyTitle>
                    <EmptyDescription>{t("description")}</EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                    {/* An empty link opens the same page again, and it works without JavaScript */}
                    <a href="" className={buttonVariants()}>
                        {t("retry")}
                    </a>
                </EmptyContent>
            </Empty>
        </main>
    );
}
