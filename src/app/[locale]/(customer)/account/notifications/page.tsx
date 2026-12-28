import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AccountShell } from "../_components/account-shell";
import { getUser } from "../_services/account.service";
import { NotificationsList } from "./_components/notifications-list";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AccountPage");
  return { title: t("metaTitle", { page: t("nav.notifications") }) };
}

export default async function NotificationsPage() {
  const t = await getTranslations("Notifications");

  return (
    <AccountShell title={t("title")}>
      <p className="text-sm text-muted-foreground">{t("description")}</p>
      <Notifications />
    </AccountShell>
  );
}

async function Notifications() {
  const { id } = await getUser();
  return <NotificationsList key={id} userId={id} />;
}
