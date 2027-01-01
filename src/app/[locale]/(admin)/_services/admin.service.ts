import "server-only";

import { getSessionCookie } from "better-auth/cookies";
import { getLocale } from "next-intl/server";
import { headers } from "next/headers";
import { cache } from "react";
import { redirect } from "@/i18n/navigation";
import { requireUser } from "@/lib/api-auth";
import { ApiError } from "@/lib/api-error";
import { can, getHome, isStaffRole, type Permission } from "@/lib/permissions";

// Admin pages call this with what they need, one of the permissions is enough.
// It sends people away the same way getUser does for the account pages
export async function getAdmin(...anyOf: [Permission, ...Permission[]]) {
  const requestHeaders = await headers();

  try {
    const { id, role } = await requireUser();
    if (can(role, ...anyOf)) return { id, role };
    // Staff who open a page that isn't theirs go to their own first page
    if (!isStaffRole(role)) throw new ApiError(403, "Forbidden");
    return redirect({ href: getHome(role) ?? "/not-allowed", locale: await getLocale() });
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;

    const guestPage = getSessionCookie(new Headers(requestHeaders)) ? "/session-expired" : "/sign-in";
    const href = error.status === 403 ? "/not-allowed" : guestPage;
    return redirect({ href, locale: await getLocale() });
  }
}

// For the menu and the header around the page. They send nobody away, the page does that
export const getSignedInUser = cache(async () =>
  requireUser().catch((error) => {
    // Guests and blocked accounts have nothing to show there
    if (error instanceof ApiError) return null;
    throw error;
  }),
);
