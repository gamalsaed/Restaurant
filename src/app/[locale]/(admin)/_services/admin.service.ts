import "server-only";

import { getSessionCookie } from "better-auth/cookies";
import { getLocale } from "next-intl/server";
import { headers } from "next/headers";
import { redirect } from "@/i18n/navigation";
import { requireAdmin } from "@/lib/api-auth";
import { ApiError } from "@/lib/api-error";

// Admin pages call this. It sends people away the same way getUser does for the account pages
export async function getAdmin() {
  const requestHeaders = await headers();

  try {
    const { id } = await requireAdmin();
    return { id };
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;

    const guestPage = getSessionCookie(new Headers(requestHeaders)) ? "/session-expired" : "/sign-in";
    const href = error.status === 403 ? "/not-allowed" : guestPage;
    return redirect({ href, locale: await getLocale() });
  }
}
