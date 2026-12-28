import type { LucideIcon } from "lucide-react";
import type { Messages } from "next-intl";

export interface SidebarNavigationItem {
  href: string;
  label: keyof Messages["Admin"]["Sidebar"]["nav"];
  Icon: LucideIcon;
}

export interface SidebarNavigationProps {
  onNavigate?: () => void;
}

export interface SidebarNavItemProps extends SidebarNavigationProps {
  item: SidebarNavigationItem;
  isActive: boolean;
}
