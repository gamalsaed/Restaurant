import { rolePermissions, staffRoles } from "@/lib/permissions";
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
  const t = await getTranslations("Admin.Staff");
  return (
    <>
      <details className="mb-4 rounded-xl border bg-card p-4">
        <summary className="cursor-pointer font-bold">{t("matrix")}</summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {staffRoles.map(role => (
            <section key={role}>
              <h2 className="font-bold">{t(`roles.${role}`)}</h2>
              <ul className="list-inside list-disc text-sm">
                {rolePermissions[role].map(permission => (
                  <li key={permission}>{t(`permissions.${permission}`)}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </details>
      <StaffManagement userId={id} />
    </>
  );
}
