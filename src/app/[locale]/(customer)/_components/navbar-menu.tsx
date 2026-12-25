"use client";

import { Bell, Globe, LogIn, Menu, User, Utensils } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSwitchLocale } from "@/hooks/use-switch-locale";
import { Link } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-clinet";

// Phones only: holds the links that don't fit in the bar
export function NavbarMenu() {
    const t = useTranslations("Navbar");
    const { data: session } = authClient.useSession();
    const { nextLocale, switchLocale } = useSwitchLocale();

    const links = session
        ? [
              { href: "/", label: t("menu"), Icon: Utensils },
              { href: "/notifications", label: t("notifications"), Icon: Bell },
              { href: "/account", label: t("account"), Icon: User },
          ]
        : [
              { href: "/", label: t("menu"), Icon: Utensils },
              { href: "/sign-in", label: t("signIn"), Icon: LogIn },
          ];

    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                render={
                    <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        aria-label={t("openMenu")}
                        className="text-primary md:hidden"
                    />
                }
            >
                <Menu aria-hidden="true" className="size-5" />
            </DropdownMenuTrigger>

            <DropdownMenuContent align="end" className="w-48">
                {links.map(({ href, label, Icon }) => (
                    <DropdownMenuItem key={href} render={<Link href={href} />} className="min-h-11 gap-2 font-bold">
                        <Icon aria-hidden="true" />
                        {label}
                    </DropdownMenuItem>
                ))}
                <DropdownMenuItem lang={nextLocale} onClick={switchLocale} className="min-h-11 gap-2 font-bold">
                    <Globe aria-hidden="true" />
                    {t("otherLanguage")}
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
