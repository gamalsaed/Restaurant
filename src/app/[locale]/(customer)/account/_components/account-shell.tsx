import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import type { AccountShellProps } from "../_types/account.types";
import { AccountNav } from "./account-nav";

export function AccountShell({ title, children }: AccountShellProps) {
  return (
    // The sidebar comes first for phones, row-reverse puts it at the far side
    // flex-1 makes it reach the footer
    <SidebarProvider className="min-h-0 flex-1 flex-col md:flex-row-reverse">
      {/* It reads the URL, which isn't known at build time on the order details page */}
      <Suspense
        fallback={<Skeleton className="h-84.5 w-full shrink-0 rounded-none md:h-auto md:w-64 lg:w-79" />}
      >
        <AccountNav />
      </Suspense>

      {/* Same side spaces as the home page */}
      <div className="min-w-0 flex-1 px-4 py-6 md:px-7 md:py-10 xl:px-14">
        <Card className="gap-3.5 p-4 md:p-6.5">
          <h1 className="text-[28px] leading-10.25 font-bold md:text-[40px] md:leading-14.5">
            {title}
          </h1>

          {/* The page shows right away, only the customer's data is waited for */}
          <Suspense fallback={<Skeleton className="h-48 w-full" />}>
            {children}
          </Suspense>
        </Card>
      </div>
    </SidebarProvider>
  );
}
