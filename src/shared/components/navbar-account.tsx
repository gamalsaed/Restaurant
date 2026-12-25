"use client";

import { Bell, User } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-clinet";
import { cn } from "cn";

const linkClass = cn(buttonVariants({ variant: "ghost" }), "hidden min-w-0 text-primary");

export function NavbarAccount() {
    const t = useTranslations("Navbar");
    const { data: session, isPending } = authClient.useSession();

    if (session) {
        return (
            <>
                <Link href="/notifications" className={cn(linkClass, "lg:inline-flex")}>
                    <Bell aria-hidden="true" className="size-4.5" />
                    {t("notifications")}
                </Link>
                <Link href="/account" className={cn(linkClass, "md:inline-flex")}>
                    <User aria-hidden="true" className="size-4.5" />
                    {t("account")}
                </Link>
            </>
        );
    }

    return (
        // hidden while loading, so signed-in users don't see "sign in" flash
        <Link href="/sign-in" className={cn(linkClass, "md:inline-flex", isPending && "invisible")}>
            {t("signIn")}
        </Link>
    );
}
