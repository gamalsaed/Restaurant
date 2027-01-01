import type { LucideIcon } from "lucide-react";
import type { Messages } from "next-intl";
import type { Permission } from "@/lib/permissions";

export interface SidebarNavigationItem {
  href: string;
  label: keyof Messages["Admin"]["Sidebar"]["nav"];
  Icon: LucideIcon;
  // The same ones its page asks for. This only hides the link, the page checks by itself
  needs: Permission[];
}

export interface SidebarNavigationProps {
  // undefined until it's known, then no page is listed
  role?: string;
  onNavigate?: () => void;
}

export interface SidebarNavItemProps extends Pick<SidebarNavigationProps, "onNavigate"> {
  item: SidebarNavigationItem;
  isActive: boolean;
}
