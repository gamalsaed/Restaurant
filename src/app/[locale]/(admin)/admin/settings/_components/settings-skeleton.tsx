import { useTranslations } from "next-intl";
import { Skeleton } from "@/components/ui/skeleton";

export function SettingsSkeleton() {
  const t = useTranslations("Admin.Settings");

  return (
    <div role="status" className="grid gap-4 lg:grid-cols-2">
      <span className="sr-only">{t("loading")}</span>
      <Skeleton className="h-192 rounded-xl" />
      <Skeleton className="h-192 rounded-xl" />
      <Skeleton className="h-180 rounded-xl lg:col-span-2" />
    </div>
  );
}
