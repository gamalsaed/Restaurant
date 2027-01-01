import { getSessionCookie } from "better-auth/cookies";
import { hasLocale } from "next-intl";
import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "./i18n/routing";
import { auth } from "./lib/auth";
import { getHome, isStaffRole } from "./lib/permissions";

const handleI18nRouting = createMiddleware(routing);

const guestOnlyPaths = ["/sign-in", "/sign-up", "/forget-password"];

// Staff and drivers stay in their own pages, every other page is for customers. A blocked one still
// needs /not-allowed, or their own pages and this file would send them back and forth forever.
// The admin pages check the permission themselves
const openSections = ["admin", "not-allowed", "session-expired", "reset-password", "offline"];

export default async function proxy(request: NextRequest) {
  const [, locale, ...rest] = request.nextUrl.pathname.split("/");

  // A URL without a language gets one first, then comes back here.
  // Guests have no cookie, so they never wait for the database
  if (
    hasLocale(routing.locales, locale) &&
    !openSections.includes(rest[0]) &&
    getSessionCookie(request)
  ) {
    // Check the real session, not just the cookie. An old cookie stays in the browser
    // after a password reset, and it would lock the user out of sign-in
    const session = await auth.api.getSession({ headers: request.headers });
    if (isStaffRole(session?.user.role)) {
      return NextResponse.redirect(new URL(`/${locale}${getHome(session?.user.role)}`, request.url));
    }
    if (session?.user.role === "driver" && rest[0] !== "driver") {
      return NextResponse.redirect(new URL(`/${locale}/driver`, request.url));
    }
    if (session && guestOnlyPaths.includes(`/${rest.join("/")}`)) {
      return NextResponse.redirect(new URL(`/${locale}`, request.url));
    }
  }

  return handleI18nRouting(request);
}

export const config = {
  // Skip /api, /trpc, /_next, /_vercel and files with a dot (e.g. favicon.ico)
  matcher: "/((?!api|trpc|_next|_vercel|.*\\..*).*)",
};
