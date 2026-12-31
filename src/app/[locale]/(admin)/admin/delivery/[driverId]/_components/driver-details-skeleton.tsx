import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

// Rows of each section: personal info, performance, history and availability.
// Performance has no rows, it shows its four cards
const sections = [5, 0, 3, 1];

export function DriverDetailsSkeleton() {
  const t = useTranslations("Admin.Drivers.Details");

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2.8fr)_minmax(0,1fr)]">
      <p role="status" className="sr-only">
        {t("loading")}
      </p>
      <Card className="gap-0 p-4 md:p-5">
        {sections.map((rows, section) => (
          <div key={section} className="border-b pb-3 last:border-b-0 last:pb-0">
            <Skeleton className="mt-7 mb-5 h-8 w-40 md:mt-10 md:mb-8" />
            {rows === 0 ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {Array.from({ length: 4 }, (_, card) => (
                  <Skeleton key={card} className="h-28 rounded-xl" />
                ))}
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {Array.from({ length: rows }, (_, row) => (
                  <div key={row} className="flex h-5 items-center justify-between">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-4 w-28" />
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </Card>
      <Card className="items-start gap-0 p-4 md:p-5">
        <Skeleton className="h-6 w-14" />
        <Skeleton className="mt-7 mb-5 h-8 w-32 md:mt-10 md:mb-8" />
        <div className="flex flex-col gap-2">
          {Array.from({ length: 4 }, (_, button) => (
            <Skeleton key={button} className="h-11 w-36 rounded-lg" />
          ))}
        </div>
      </Card>
    </div>
  );
}
