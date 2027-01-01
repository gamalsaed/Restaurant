import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { Skeleton } from "@/components/ui/skeleton";
import { Toaster } from "@/components/ui/sonner";
import { getAdmin } from "../../_services/admin.service";
import { CategoriesTable } from "./_components/categories-table";
import { CreateCategoryDialog } from "./_components/create-category-dialog";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.Categories");
  return { title: t("title"), robots: { index: false } };
}

export default async function CategoriesPage() {
  const t = await getTranslations("Admin.Categories");

  return (
    <div className="px-4 py-6 md:px-6 md:py-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl leading-9 font-bold">{t("title")}</h1>
          <p className="text-[0.8125rem] leading-5 text-muted-foreground">{t("subtitle")}</p>
        </div>
        <CreateCategoryDialog />
      </div>
      <div className="mt-5">
        <Suspense fallback={<Skeleton className="h-89 rounded-xl" />}>
          <Categories />
        </Suspense>
      </div>
      <Toaster position="top-center" />
    </div>
  );
}

async function Categories() {
  const { id } = await getAdmin("menu.manage");
  return <CategoriesTable userId={id} />;
}
