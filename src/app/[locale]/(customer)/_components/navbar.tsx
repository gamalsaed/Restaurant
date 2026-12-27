"use client";

import { ShoppingBag } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Suspense, useContext } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { CartContext } from "@/shared/providers/cart-provider";
import { cn } from "cn";
import { LanguageSwitch } from "./language-switch";
import { NavbarAccount } from "./navbar-account";
import { NavbarMenu } from "./navbar-menu";

export function Navbar() {
    const t = useTranslations("Navbar");
    const locale = useLocale();
    const { count } = useContext(CartContext);

    return (
        <header className="border-b bg-card">
            <nav
                aria-label={t("label")}
                className="flex min-h-17 items-center gap-1 px-4 sm:gap-2 md:min-h-19.5 md:gap-3.5 md:px-7.5 xl:px-14.5"
            >
                <Link href="/" className="me-auto flex flex-col font-bold whitespace-nowrap text-primary">
                    <span className="text-[22px] leading-8 md:text-[27px] md:leading-9.75 ltr:text-base sm:ltr:text-lg md:ltr:text-[23px]">
                        {t("brand")}
                    </span>
                    {locale === "ar" && (
                        <span className="hidden text-[10px] leading-3.75 font-normal text-muted-foreground md:block">
                            {t("tagline")}
                        </span>
                    )}
                </Link>

                <Link
                    href="/menu"
                    className={cn(buttonVariants({ variant: "ghost" }), "hidden min-w-0 text-primary lg:inline-flex")}
                >
                    {t("menu")}
                </Link>
                <NavbarAccount />
                {/* Both read the URL, which isn't known at build time on pages like an order's details */}
                <Suspense fallback={<Skeleton className="size-11 md:w-28" />}>
                    <LanguageSwitch />
                    <NavbarMenu />
                </Suspense>

                <Link href="/cart" className={cn(buttonVariants(), "min-w-0")}>
                    <ShoppingBag aria-hidden="true" className="size-4.5" />
                    <span>
                        <span className="max-md:sr-only">{t("cart")} · </span>
                        {count}
                    </span>
                </Link>
            </nav>
        </header>
    );
}
