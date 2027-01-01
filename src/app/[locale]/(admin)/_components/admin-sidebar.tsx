import { useTranslations } from "next-intl";
import { Suspense } from "react";
import type { SidebarNavigationProps } from "../_types/sidebar.types";
import { SidebarEnvironmentInfo } from "./sidebar-environment-info";
import { SidebarHeader } from "./sidebar-header";
import { SidebarNavigation } from "./sidebar-navigation";

// The same content for the desktop sidebar and the mobile drawer
export function AdminSidebar({ role, onNavigate }: SidebarNavigationProps) {
  const t = useTranslations("Admin.Sidebar");

  return (
    <div className="h-full overflow-x-hidden overflow-y-auto bg-sidebar [scrollbar-color:var(--sidebar-accent)_transparent] [scrollbar-width:thin] px-4 pt-6.5 pb-4 text-sidebar-foreground">
      <SidebarHeader />
      <p className="pt-4 pb-3.5 text-xs leading-5 font-bold text-[#C9B1A1]">{t("section")}</p>
      {/* It reads the URL, which isn't known at build time on pages like an order's details */}
      <Suspense fallback={<div className="h-134" />}>
        <SidebarNavigation role={role} onNavigate={onNavigate} />
      </Suspense>
      <div className="mt-3.5 border-t border-cream/20 pt-4">
        <SidebarEnvironmentInfo />
      </div>
    </div>
  );
}
