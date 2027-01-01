"use client";

import { useTranslations } from "next-intl";
import { usePathname } from "@/i18n/navigation";
import { can } from "@/lib/permissions";
import { sidebarNavigation } from "../_constants/sidebar-navigation";
import type { SidebarNavigationProps } from "../_types/sidebar.types";
import { isActiveRoute } from "../_utils/sidebar.utils";
import { SidebarNavItem } from "./sidebar-nav-item";

export function SidebarNavigation({ role, onNavigate }: SidebarNavigationProps) {
  const t = useTranslations("Admin.Sidebar");
  const pathname = usePathname();

  return (
    <nav aria-label={t("section")}>
      <ul className="flex flex-col gap-1">
        {sidebarNavigation.filter(({ needs }) => can(role, ...needs)).map((item) => (
          <SidebarNavItem
            key={item.href}
            item={item}
            isActive={isActiveRoute(pathname, item.href)}
            onNavigate={onNavigate}
          />
        ))}
      </ul>
    </nav>
  );
}
