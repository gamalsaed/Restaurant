import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AccountShell } from "../_components/account-shell";
import { ProfileForm } from "../_components/profile-form";
import { getUser } from "../_services/account.service";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AccountPage");
  return { title: t("metaTitle", { page: t("edit.title") }) };
}

export default async function EditPage() {
  const t = await getTranslations("AccountPage");

  return (
    <AccountShell title={t("edit.title")}>
      <Edit />
    </AccountShell>
  );
}

async function Edit() {
  return <ProfileForm user={await getUser()} />;
}
