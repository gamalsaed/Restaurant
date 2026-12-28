import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AccountOverview } from "./_components/account-overview";
import { AccountShell } from "./_components/account-shell";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AccountPage");
  return { title: t("metaTitle", { page: t("overview.title") }) };
}

export default async function AccountPage() {
  const t = await getTranslations("AccountPage");

  return (
    <AccountShell title={t("overview.title")}>
      <AccountOverview />
    </AccountShell>
  );
}
