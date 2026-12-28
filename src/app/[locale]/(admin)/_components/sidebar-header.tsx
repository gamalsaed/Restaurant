import { useTranslations } from "next-intl";

export function SidebarHeader() {
  const t = useTranslations("Admin.Sidebar");

  return (
    <div className="border-b border-cream/20 px-3 pb-6">
      <p className="text-[28px] leading-10.5 font-bold whitespace-nowrap text-cream ltr:text-xl ltr:leading-10.5">
        {t("brand")}
      </p>
      <p className="mt-0.75 text-[13px] leading-5.5 text-[#C9B1A1]">{t("tagline")}</p>
    </div>
  );
}
