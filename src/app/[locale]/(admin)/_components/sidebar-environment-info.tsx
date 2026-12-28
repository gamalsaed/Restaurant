import { useTranslations } from "next-intl";

export function SidebarEnvironmentInfo() {
  const t = useTranslations("Admin.Sidebar.environment");

  return (
    <div className="rounded-lg bg-sidebar-accent p-3">
      <p className="text-[13px] leading-6 font-bold text-cream">{t("title")}</p>
      <p className="text-[11px] leading-6 text-[#C9B1A1]">{t("description")}</p>
    </div>
  );
}
