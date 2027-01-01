"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-clinet";

// Big screens only, phones have them in the menu button
export function NavbarLinks() {
    const t = useTranslations("Navbar");
    const pathname = usePathname();
    const { data: session } = authClient.useSession();

    const links = [
        { href: "/", label: t("home") },
        { href: "/menu", label: t("menu") },
        ...(session ? [{ href: "/account/orders", label: t("orders") }] : []),
    ];

    return (
        <ul className="me-auto hidden items-center gap-2 lg:flex">
            {links.map(({ href, label }) => {
                const isCurrent = pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));

                return (
                    <li key={href}>
                        <Link
                            href={href}
                            aria-current={isCurrent ? "page" : undefined}
                            className="flex min-h-11 items-center border-y-3 border-transparent px-3 font-extrabold outline-none hover:text-primary focus-visible:rounded-lg focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current=page]:border-b-primary"
                        >
                            {label}
                        </Link>
                    </li>
                );
            })}
        </ul>
    );
}
