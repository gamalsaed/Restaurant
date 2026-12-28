"use client";

import { User } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { NotificationsPopover } from "@/features/notifications/_components/notifications-popover";
import { authClient } from "@/lib/auth-clinet";
import { cn } from "cn";

const linkClass = cn(buttonVariants({ variant: "ghost" }), "hidden min-w-0 text-primary");

export function NavbarAccount() {
    const t = useTranslations("Navbar");
    const { data: session, isPending } = authClient.useSession();

    if (session) {
        return (
            <>
                <NotificationsPopover
                    key={session.user.id}
                    userId={session.user.id}
                    audience="customer"
                    variant="customer"
                    viewAllHref="/account/notifications"
                    ordersHref="/account/orders"
                />
                <Link href="/account" className={cn(linkClass, "md:inline-flex")}>
                    <User aria-hidden="true" className="size-4.5" />
                    {t("account")}
                </Link>
            </>
        );
    }

    return (
        // hidden while loading, so signed-in users don't see "sign in" flash.
        // No prefetch: signed-in users get sent home from this page, and the browser
        // would remember that and send them home again after their session ends
        <Link
            href="/sign-in"
            prefetch={false}
            className={cn(linkClass, "md:inline-flex", isPending && "invisible")}
        >
            {t("signIn")}
        </Link>
    );
}
