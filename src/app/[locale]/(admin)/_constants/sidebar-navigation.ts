import {
  Bell,
  ChartColumn,
  ClipboardList,
  Folder,
  History,
  House,
  IdCard,
  LayoutGrid,
  Settings,
  SquareKanban,
  SquareMenu,
  TicketPercent,
  Truck,
  Users,
} from "lucide-react";
import { notificationPermissions } from "@/lib/permissions";
import type { SidebarNavigationItem } from "../_types/sidebar.types";

export const sidebarNavigation: SidebarNavigationItem[] = [
  { href: "/admin/overview", label: "overview", Icon: LayoutGrid, needs: ["reports.view"] },
  { href: "/admin", label: "board", Icon: SquareKanban, needs: ["orders.view"] },
  { href: "/admin/orders", label: "orders", Icon: ClipboardList, needs: ["orders.view"] },
  { href: "/admin/menu", label: "menu", Icon: SquareMenu, needs: ["menu.manage"] },
  { href: "/admin/categories", label: "categories", Icon: Folder, needs: ["menu.manage"] },
  { href: "/admin/coupons", label: "coupons", Icon: TicketPercent, needs: ["coupons.manage"] },
  { href: "/admin/home", label: "home", Icon: House, needs: ["home.manage"] },
  { href: "/admin/customers", label: "customers", Icon: Users, needs: ["customers.manage"] },
  { href: "/admin/delivery", label: "delivery", Icon: Truck, needs: ["drivers.manage"] },
  { href: "/admin/reports", label: "reports", Icon: ChartColumn, needs: ["reports.view"] },
  {
    href: "/admin/notifications",
    label: "notifications",
    Icon: Bell,
    needs: [...notificationPermissions],
  },
  { href: "/admin/staff", label: "staff", Icon: IdCard, needs: ["staff.manage"] },
  { href: "/admin/activity", label: "activity", Icon: History, needs: ["activity.view"] },
  { href: "/admin/settings", label: "settings", Icon: Settings, needs: ["settings.manage"] },
];
