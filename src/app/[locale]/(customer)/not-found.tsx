import { SearchX } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonVariants } from "@/components/ui/button";
import {
    Empty,
    EmptyContent,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from "@/components/ui/empty";
import { Link } from "@/i18n/navigation";

export default function NotFound() {
    const t = useTranslations("NotFound");

    return (
        <div className="mx-auto max-w-2xl px-4 py-10 md:py-20">
            <Empty>
                <EmptyHeader>
                    <EmptyMedia variant="icon">
                        <SearchX aria-hidden="true" />
                    </EmptyMedia>
                    <EmptyTitle>
                        <h1>{t("title")}</h1>
                    </EmptyTitle>
                    <EmptyDescription>{t("description")}</EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                    <Link href="/" className={buttonVariants()}>
                        {t("backHome")}
                    </Link>
                </EmptyContent>
            </Empty>
        </div>
    );
}
