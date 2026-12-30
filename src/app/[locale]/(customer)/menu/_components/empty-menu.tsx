import { UtensilsCrossed } from "lucide-react";
import { useTranslations } from "next-intl";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import type { EmptyMenuProps } from "../_types/menu.types";

// The menu has no dishes at all, which is not the same as a search that found nothing
export function EmptyMenu({ heading: Heading }: EmptyMenuProps) {
    const t = useTranslations("MenuPage");

    return (
        <Empty>
            <EmptyHeader>
                <EmptyMedia variant="icon">
                    <UtensilsCrossed aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle>
                    <Heading>{t("noDishesTitle")}</Heading>
                </EmptyTitle>
                <EmptyDescription>{t("noDishesDescription")}</EmptyDescription>
            </EmptyHeader>
        </Empty>
    );
}
