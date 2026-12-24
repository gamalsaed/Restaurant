import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "./i18n/routing";
import { auth } from "./lib/auth";

const handleI18nRouting = createMiddleware(routing);

const guestOnlyPaths = ["/sign-in", "/sign-up", "/forget-password"];

export default async function proxy(request: NextRequest) {
  const [, locale, ...rest] = request.nextUrl.pathname.split("/");

  if (guestOnlyPaths.includes(`/${rest.join("/")}`)) {
    // Check the real session, not just the cookie. An old cookie stays in the browser
    // after a password reset, and it would lock the user out of sign-in
    const session = await auth.api.getSession({ headers: request.headers });
    if (session) return NextResponse.redirect(new URL(`/${locale}`, request.url));
  }

  return handleI18nRouting(request);
}

export const config = {
  // Skip /api, /trpc, /_next, /_vercel and files with a dot (e.g. favicon.ico)
  matcher: "/((?!api|trpc|_next|_vercel|.*\\..*).*)",
};
