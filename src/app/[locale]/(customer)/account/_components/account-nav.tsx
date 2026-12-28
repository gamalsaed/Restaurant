"use client";

import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Sidebar,
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
} from "@/components/ui/sidebar";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-clinet";
import { ErrorBox } from "@/shared/components/error-box";

const links = [
  { href: "/account", label: "overview" },
  { href: "/account/profile", label: "profile" },
  { href: "/account/password", label: "password" },
  { href: "/account/addresses", label: "addresses" },
  { href: "/account/orders", label: "orders" },
  { href: "/account/notifications", label: "notifications" },
] as const;

export function AccountNav() {
  const t = useTranslations("AccountPage");
  const pathname = usePathname();
  const router = useRouter();

  // Pages inside a section keep it selected, but every page is inside "/account"
  const isCurrent = (href: string) =>
    pathname === href || (href !== "/account" && pathname.startsWith(`${href}/`));

  const { mutate: signOut, isPending, error } = useMutation({
    mutationFn: async () => {
      const { error } = await authClient.signOut();
      if (error) throw new Error(t("signOutError"));
    },
    onSuccess: () => {
      router.push("/");
      router.refresh();
    },
  });

  return (
    // The sidebar colors are dark for the admin, here it takes the light ones
    <Sidebar
      collapsible="none"
      className="h-auto w-full shrink-0 border-b [--sidebar-accent-foreground:var(--primary-hover)] [--sidebar-accent:var(--cream)] [--sidebar-border:var(--border)] [--sidebar-foreground:var(--primary-hover)] [--sidebar-primary-foreground:var(--primary-hover)] [--sidebar-primary:var(--error-surface)] [--sidebar:var(--card)] md:w-64 md:border-b-0 md:border-s lg:w-79"
    >
      <SidebarGroup className="gap-2 p-3 md:py-10">
        <nav aria-label={t("nav.label")}>
          <SidebarMenu className="gap-2">
            {links.map(({ href, label }) => (
              <SidebarMenuItem key={href}>
                <SidebarMenuButton
                  isActive={isCurrent(href)}
                  render={
                    <Link
                      href={href}
                      aria-current={isCurrent(href) ? "page" : undefined}
                    />
                  }
                >
                  {t(`nav.${label}`)}
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </nav>
        <SidebarSeparator className="mx-0" />
        <Button variant="outline" loading={isPending} disabled={isPending} onClick={() => signOut()}>
          {t("signOut")}
        </Button>
        <ErrorBox error={error?.message} />
      </SidebarGroup>
    </Sidebar>
  );
}
