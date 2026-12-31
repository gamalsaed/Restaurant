import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { NotificationsPopover } from "@/features/notifications/_components/notifications-popover";
import { requireUser } from "@/lib/api-auth";
import { ApiError } from "@/lib/api-error";
import { AdminBreadcrumbs } from "./admin-breadcrumbs";
import { AdminLanguageSwitch } from "./admin-language-switch";
import { AdminUserInfo } from "./admin-user-info";
import { MobileSidebar } from "./mobile-sidebar";
import { SignOutButton } from "./sign-out-button";

export function AdminHeader() {
  return (
    <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b bg-card px-4 lg:px-5">
      <div className="lg:hidden">
        <MobileSidebar />
      </div>
      {/* It reads the URL, which isn't known at build time on pages like an order's details */}
      <Suspense fallback={<Skeleton className="h-4 w-32" />}>
        <AdminBreadcrumbs />
      </Suspense>
      <div className="ms-auto flex shrink-0 items-center gap-2">
        {/* It reads the URL too. Kept apart from the account, so it doesn't wait for the session */}
        <Suspense fallback={<Skeleton className="size-9 md:w-22" />}>
          <AdminLanguageSwitch />
        </Suspense>
        <Suspense fallback={<Skeleton className="h-9 w-18 md:w-44" />}>
          <AdminAccount />
        </Suspense>
      </div>
    </header>
  );
}

async function AdminAccount() {
  const user = await requireUser().catch((error) => {
    // Guests and blocked accounts have nothing to show here
    if (error instanceof ApiError) return null;
    throw error;
  });
  if (!user) return null;

  return (
    <>
      <NotificationsPopover
        key={user.id}
        userId={user.id}
        audience="admin"
        variant="admin"
        viewAllHref="/admin/notifications"
        ordersHref="/admin/orders"
      />
      <AdminUserInfo name={user.name} />
      <SignOutButton />
    </>
  );
}
