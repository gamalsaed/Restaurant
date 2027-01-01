import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Toaster } from "@/components/ui/sonner";
import { DriverHeader } from "./_components/driver-header";
import { DriverNav } from "./_components/driver-nav";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Driver");
  return { title: t("metaTitle"), robots: { index: false } };
}

// Every page checks the driver by itself, a layout doesn't run again when the page changes
export default function DriverLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <DriverHeader />
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-5 px-4 py-5 md:px-6 md:py-7">
        {children}
      </main>
      {/* It reads the URL, which isn't known at build time on an order's page */}
      <Suspense fallback={null}>
        <DriverNav />
      </Suspense>
      <Toaster position="top-center" />
    </div>
  );
}
