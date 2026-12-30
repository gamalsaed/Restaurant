"use client";

import { useTranslations } from "next-intl";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Link, usePathname } from "@/i18n/navigation";
import { sidebarNavigation } from "../_constants/sidebar-navigation";
import { isActiveRoute } from "../_utils/sidebar.utils";

export function AdminBreadcrumbs() {
  const t = useTranslations("Admin");
  const pathname = usePathname();
  const page = sidebarNavigation.find(({ href }) => isActiveRoute(pathname, href));

  // The name of a page inside one of the sidebar's pages
  let innerPage: string | undefined;
  if (pathname.startsWith("/admin/orders/")) innerPage = t("Orders.Details.title");
  else if (pathname === "/admin/menu/new") innerPage = t("Products.Form.newTitle");
  else if (pathname.startsWith("/admin/menu/")) innerPage = t("Products.Form.editPage");

  return (
    <Breadcrumb aria-label={t("Header.breadcrumb")} className="min-w-0">
      <BreadcrumbList className="flex-nowrap gap-2 text-xs whitespace-nowrap">
        {/* Phones only have room for the page's name */}
        <BreadcrumbItem className="max-sm:hidden">
          <BreadcrumbLink render={<Link href="/admin" />}>{t("Header.root")}</BreadcrumbLink>
        </BreadcrumbItem>
        {page && (
          <>
            <BreadcrumbSeparator className="max-sm:hidden" />
            {innerPage && (
              <>
                <BreadcrumbItem className="max-sm:hidden">
                  <BreadcrumbLink render={<Link href={page.href} />}>
                    {t(`Sidebar.nav.${page.label}`)}
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator className="max-sm:hidden" />
              </>
            )}
            <BreadcrumbItem className="min-w-0">
              <BreadcrumbPage className="truncate font-bold">
                {innerPage ?? t(`Sidebar.nav.${page.label}`)}
              </BreadcrumbPage>
            </BreadcrumbItem>
          </>
        )}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
