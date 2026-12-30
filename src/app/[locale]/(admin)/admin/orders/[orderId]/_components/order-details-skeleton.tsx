import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

// Customer, items and payment
const sections = [3, 3, 6];

export function OrderDetailsSkeleton() {
  const t = useTranslations("Admin.Orders.Details");

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2.25fr)_minmax(0,1fr)]">
      <p role="status" className="sr-only">
        {t("loading")}
      </p>
      <Card className="gap-0 p-4 md:p-5">
        <div className="flex h-8 items-center justify-between">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-6 w-24" />
        </div>
        {sections.map((rows, section) => (
          <div key={section} className="border-b pb-3 last:border-b-0 last:pb-0">
            <Skeleton className="mt-8 mb-6 h-7 w-36 md:mt-11 md:mb-9" />
            <div className="flex flex-col gap-3">
              {Array.from({ length: rows }, (_, row) => (
                <div key={row} className="flex h-5 items-center justify-between">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-4 w-28" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </Card>
      <Card className="gap-0 p-4 md:p-5">
        <Skeleton className="mt-4 mb-6 h-7 w-36" />
        <Skeleton className="h-34 rounded-lg" />
        <Skeleton className="mt-4 h-4 w-48" />
        <Skeleton className="mt-12 mb-9 h-7 w-32" />
        <Skeleton className="h-4 w-full" />
      </Card>
    </div>
  );
}
