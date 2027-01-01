import { Suspense } from "react";
import { Toaster } from "@/components/ui/sonner";
import { AdminHeader } from "./_components/admin-header";
import { AdminSidebar } from "./_components/admin-sidebar";
import { getSignedInUser } from "./_services/admin.service";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-62.5 shrink-0 lg:block">
        <Suspense fallback={<AdminSidebar />}>
          <StaffSidebar />
        </Suspense>
      </aside>
      <div className="min-w-0 flex-1">
        <AdminHeader />
        <main>{children}</main>
      </div>
      <Toaster position="top-center" />
    </div>
  );
}

async function StaffSidebar() {
  return <AdminSidebar role={(await getSignedInUser())?.role} />;
}
