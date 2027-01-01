import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PasswordForm } from "@/shared/components/password-form";
import { AccountShell } from "../_components/account-shell";
import { getUser } from "../_services/account.service";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AccountPage");
  return { title: t("metaTitle", { page: t("password.title") }) };
}

export default async function PasswordPage() {
  const t = await getTranslations("AccountPage");

  return (
    <AccountShell title={t("password.title")}>
      <Password />
    </AccountShell>
  );
}

async function Password() {
  await getUser();
  return <PasswordForm />;
}
