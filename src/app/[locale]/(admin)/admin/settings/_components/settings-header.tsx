import { useTranslations } from "next-intl";

export function SettingsHeader({ children }: { children?: React.ReactNode }) {
  const t = useTranslations("Admin.Settings");

  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-2xl leading-9 font-bold">{t("title")}</h1>
        <p className="text-[0.8125rem] leading-5 text-muted-foreground">{t("subtitle")}</p>
      </div>
      {children}
    </div>
  );
}
