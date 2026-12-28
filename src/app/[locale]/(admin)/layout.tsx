import { useTranslations } from "next-intl";
import { AdminSidebar } from "./_components/admin-sidebar";
import { MobileSidebar } from "./_components/mobile-sidebar";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const t = useTranslations("Admin.Sidebar");

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <aside className="sticky top-0 hidden h-dvh w-62.5 shrink-0 lg:block">
        <AdminSidebar />
      </aside>
      <header className="sticky top-0 z-10 flex min-h-17 items-center gap-3 border-b bg-card px-4 lg:hidden">
        <MobileSidebar />
        <span className="text-lg font-bold text-primary">{t("brand")}</span>
      </header>
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
