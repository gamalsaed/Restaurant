import { getSessionCookie } from "better-auth/cookies";
import { getLocale } from "next-intl/server";
import { headers } from "next/headers";
import { redirect } from "@/i18n/navigation";
import { requireCustomer } from "@/lib/api-auth";
import { ApiError } from "@/lib/api-error";

// Every account page calls this, so guests always end up on the sign-in page.
// A cookie without a session means the customer was signed in and the session ended.
// Drivers, admins and blocked accounts go to the not-allowed page.
export async function getUser() {
  const requestHeaders = await headers();

  try {
    const { id, name, email, phoneNumber } = await requireCustomer();
    return { id, name, email, phoneNumber };
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;

    const guestPage = getSessionCookie(new Headers(requestHeaders)) ? "/session-expired" : "/sign-in";
    const href = error.status === 403 ? "/not-allowed" : guestPage;
    return redirect({ href, locale: await getLocale() });
  }
}
