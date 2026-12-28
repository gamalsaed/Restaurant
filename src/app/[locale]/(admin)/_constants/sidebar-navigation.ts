import {
  Bell,
  ChartColumn,
  ClipboardList,
  Folder,
  LayoutGrid,
  Settings,
  SquareMenu,
  Truck,
  Users,
} from "lucide-react";
import type { SidebarNavigationItem } from "../_types/sidebar.types";

export const sidebarNavigation: SidebarNavigationItem[] = [
  { href: "/admin", label: "overview", Icon: LayoutGrid },
  { href: "/admin/orders", label: "orders", Icon: ClipboardList },
  { href: "/admin/menu", label: "menu", Icon: SquareMenu },
  { href: "/admin/categories", label: "categories", Icon: Folder },
  { href: "/admin/customers", label: "customers", Icon: Users },
  { href: "/admin/delivery", label: "delivery", Icon: Truck },
  { href: "/admin/reports", label: "reports", Icon: ChartColumn },
  { href: "/admin/notifications", label: "notifications", Icon: Bell },
  { href: "/admin/settings", label: "settings", Icon: Settings },
];
