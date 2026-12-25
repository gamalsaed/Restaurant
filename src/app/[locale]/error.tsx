"use client";

import { TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
    Empty,
    EmptyContent,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from "@/components/ui/empty";
import { Link } from "@/i18n/navigation";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
    const t = useTranslations("ErrorPage");

    useEffect(() => {
        console.error(error);
    }, [error]);

    return (
        <main className="mx-auto max-w-2xl px-4 py-10 md:py-20">
            <Empty>
                <EmptyHeader>
                    <EmptyMedia variant="icon">
                        <TriangleAlert aria-hidden="true" />
                    </EmptyMedia>
                    <EmptyTitle>
                        <h1>{t("title")}</h1>
                    </EmptyTitle>
                    <EmptyDescription>{t("description")}</EmptyDescription>
                </EmptyHeader>
                <EmptyContent className="flex-row flex-wrap justify-center gap-2">
                    <Button type="button" onClick={() => retry()}>
                        {t("retry")}
                    </Button>
                    <Link href="/" className={buttonVariants({ variant: "outline" })}>
                        {t("backHome")}
                    </Link>
                </EmptyContent>
            </Empty>
        </main>
    );
}
