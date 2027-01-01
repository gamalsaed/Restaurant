import type { Metadata } from "next";
import { Suspense } from "react";
import { ClipboardList, TriangleAlert } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { getRestaurantSettings } from "@/features/admin-orders/_services/restaurant-settings.service";
import { Link } from "@/i18n/navigation";
import { can } from "@/lib/permissions";
import { getAdmin } from "../_services/admin.service";
import { BoardSkeleton } from "./_components/board-skeleton";
import { OperationsBoard } from "./_components/operations-board";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.Board");
  return { title: t("name"), robots: { index: false } };
}

export default async function AdminPage() {
  const t = await getTranslations("Admin.Board");

  return (
    <div className="px-4 py-6 md:px-7.5 md:py-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl leading-9 font-bold">{t("title")}</h1>
          <p className="text-[13px] leading-5 text-muted-foreground">{t("subtitle")}</p>
        </div>
        <Link href="/admin/orders" className={buttonVariants({ variant: "outline" })}>
          <ClipboardList aria-hidden="true" />
          {t("tableView")}
        </Link>
      </div>
      {/* It's only an explanation, not something to announce as an alert */}
      <Alert role="note" variant="info" className="mt-6 px-4 py-3.5">
        <TriangleAlert aria-hidden="true" />
        <AlertTitle className="text-sm">{t("noticeTitle")}</AlertTitle>
        <AlertDescription>{t("noticeDescription")}</AlertDescription>
      </Alert>
      <div className="mt-5">
        <Suspense fallback={<BoardSkeleton />}>
          <Board />
        </Suspense>
      </div>
    </div>
  );
}

async function Board() {
  const { id, role } = await getAdmin("orders.view");
  const { timeZone, currency } = await getRestaurantSettings();
  return (
    <OperationsBoard
      userId={id}
      canProcess={can(role, "orders.process")}
      timeZone={timeZone}
      currency={currency}
    />
  );
}
