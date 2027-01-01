"use client";

import { cn } from "cn";
import { Clock, House, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";

const links = [
  { href: "/driver", label: "orders", Icon: House },
  { href: "/driver/history", label: "history", Icon: Clock },
  { href: "/driver/account", label: "account", Icon: UserRound },
] as const;

export function DriverNav() {
  const t = useTranslations("Driver.nav");
  const pathname = usePathname();

  // An order has its own buttons there
  if (pathname.startsWith("/driver/orders/")) return null;

  const active = links.findLast(({ href }) => pathname.startsWith(href))?.href;

  return (
    <nav
      aria-label={t("label")}
      className="sticky bottom-0 z-10 border-t bg-card pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto grid max-w-4xl grid-cols-3 gap-2 px-4 py-2 md:px-6">
        {links.map(({ href, label, Icon }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={href === active ? "page" : undefined}
              className={cn(
                "flex min-h-13 flex-col items-center justify-center gap-1 rounded-lg text-xs font-bold text-muted-foreground outline-none focus-visible:inset-ring-2 focus-visible:inset-ring-ring",
                href === active && "bg-error-surface text-primary",
              )}
            >
              <Icon aria-hidden="true" className="size-5" />
              {t(label)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
