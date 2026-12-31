"use client";

import { Globe } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useSwitchLocale } from "@/hooks/use-switch-locale";

export function AdminLanguageSwitch() {
  const t = useTranslations("Navbar");
  const { nextLocale, switchLocale } = useSwitchLocale();

  return (
    <Button
      type="button"
      variant="outline"
      lang={nextLocale}
      onClick={switchLocale}
      // Only the icon on phones. The invisible edge around it makes it easier to tap
      className="relative h-9 w-9 min-w-0 px-0 text-xs after:absolute after:-inset-1.25 md:w-auto md:px-3 md:after:hidden"
    >
      <Globe aria-hidden="true" className="size-3.5" />
      <span className="max-md:sr-only">{t("otherLanguage")}</span>
    </Button>
  );
}
