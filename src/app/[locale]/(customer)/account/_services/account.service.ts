import { getLocale } from "next-intl/server";
import { headers } from "next/headers";
import { redirect } from "@/i18n/navigation";
import { auth } from "@/lib/auth";

// Every account page calls this, so guests always end up on the sign-in page
export async function getUser() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return redirect({ href: "/sign-in", locale: await getLocale() });

  const { id, name, email, phoneNumber } = session.user;
  return { id, name, email, phoneNumber: phoneNumber ?? null };
}
