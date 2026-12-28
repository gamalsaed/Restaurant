import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AccountShell } from "../_components/account-shell";
import { ProfileForm } from "../_components/profile-form";
import { getUser } from "../_services/account.service";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AccountPage");
  return { title: t("metaTitle", { page: t("title") }) };
}

export default async function ProfilePage() {
  const t = await getTranslations("AccountPage");

  return (
    <AccountShell title={t("title")}>
      <Profile />
    </AccountShell>
  );
}

async function Profile() {
  const user = await getUser();
  // Next keeps the form in memory, the key gives another customer a new one
  return <ProfileForm key={user.id} user={user} />;
}
