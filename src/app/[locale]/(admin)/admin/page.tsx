import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.Sidebar.nav");
  return { title: t("overview"), robots: { index: false } };
}

export default async function AdminPage() {
  const t = await getTranslations("Admin.Sidebar.nav");

  return <h1 className="p-4 text-2xl font-bold md:p-7.5">{t("overview")}</h1>;
}
