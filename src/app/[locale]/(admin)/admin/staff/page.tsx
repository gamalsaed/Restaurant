import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { getAdmin } from "../../_services/admin.service";
import { StaffManagement } from "./_components/staff-management";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.Staff");
  return { title: t("title"), robots: { index: false } };
}

export default function StaffPage() {
  return (
    <div className="px-4 py-6 md:px-6 md:py-7">
      <Suspense fallback={<Skeleton className="h-100 rounded-xl" />}>
        <Staff />
      </Suspense>
    </div>
  );
}

async function Staff() {
  const { id } = await getAdmin("staff.manage");
  return <StaffManagement userId={id} />;
}
