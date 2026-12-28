import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { SidebarNavItemProps } from "../_types/sidebar.types";

export function SidebarNavItem({ item, isActive, onNavigate }: SidebarNavItemProps) {
  const t = useTranslations("Admin.Sidebar.nav");
  const { href, label, Icon } = item;

  return (
    <li>
      <Link
        href={href}
        aria-current={isActive ? "page" : undefined}
        onClick={onNavigate}
        className={cn(
          "flex h-12.5 items-center gap-3 rounded-lg px-3 text-[15px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-sidebar-ring",
          isActive
            ? "bg-sidebar-primary font-bold text-sidebar-primary-foreground"
            : "text-sidebar-foreground/90 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
        )}
      >
        <Icon aria-hidden="true" className={cn("size-5 shrink-0", !isActive && "text-[#DECCBE]")} />
        <span className="truncate">{t(label)}</span>
      </Link>
    </li>
  );
}
