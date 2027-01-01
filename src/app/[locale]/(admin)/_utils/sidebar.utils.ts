// The pathname comes without the locale, like "/admin/orders/123"
export function isActiveRoute(pathname: string, href: string) {
  if (pathname === href) return true;
  // Every admin page starts with /admin, so the board only matches itself
  return href !== "/admin" && pathname.startsWith(`${href}/`);
}
