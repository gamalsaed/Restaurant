import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { requireDriver } from "@/lib/api-auth";
import { ApiError } from "@/lib/api-error";
import { DriverBell } from "./driver-bell";

export function DriverHeader() {
  const t = useTranslations("Driver");

  return (
    <header className="sticky top-0 z-10 border-b bg-card">
      <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-3 px-4 md:px-6">
        <Link href="/driver" className="min-w-0">
          <span className="block truncate text-base leading-6 font-bold text-primary">{t("brand")}</span>
          <span className="block text-xs text-muted-foreground">{t("subtitle")}</span>
        </Link>
        <Suspense fallback={<Skeleton className="size-11" />}>
          <Bell />
        </Suspense>
      </div>
    </header>
  );
}

async function Bell() {
  const driver = await requireDriver().catch((error) => {
    // The page itself sends them away
    if (error instanceof ApiError) return null;
    throw error;
  });
  return driver && <DriverBell key={driver.id} userId={driver.id} />;
}
