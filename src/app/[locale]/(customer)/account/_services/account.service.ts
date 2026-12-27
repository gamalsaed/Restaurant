import { getSessionCookie } from "better-auth/cookies";
import { getLocale } from "next-intl/server";
import { headers } from "next/headers";
import { redirect } from "@/i18n/navigation";
import { auth } from "@/lib/auth";

// Every account page calls this, so guests always end up on the sign-in page.
// A cookie without a session means the customer was signed in and the session ended.
export async function getUser() {
  const requestHeaders = await headers();
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session) {
    const href = getSessionCookie(new Headers(requestHeaders)) ? "/session-expired" : "/sign-in";
    return redirect({ href, locale: await getLocale() });
  }

  const { id, name, email, phoneNumber } = session.user;
  return { id, name, email, phoneNumber: phoneNumber ?? null };
}
