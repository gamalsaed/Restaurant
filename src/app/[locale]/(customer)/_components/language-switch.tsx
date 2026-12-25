"use client";

import { Globe } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useSwitchLocale } from "@/hooks/use-switch-locale";

export function LanguageSwitch() {
    const t = useTranslations("Navbar");
    const { nextLocale, switchLocale } = useSwitchLocale();

    return (
        <Button
            type="button"
            variant="outline"
            lang={nextLocale}
            onClick={switchLocale}
            className="hidden min-w-0 md:inline-flex"
        >
            <Globe aria-hidden="true" className="size-4.5" />
            {t("otherLanguage")}
        </Button>
    );
}
