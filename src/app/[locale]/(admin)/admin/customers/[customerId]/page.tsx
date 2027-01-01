import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { getRestaurantSettings } from "@/features/admin-orders/_services/restaurant-settings.service";
import { getAdmin } from "../../../_services/admin.service";
import { CustomerDetails } from "./_components/customer-details";
import { CustomerDetailsSkeleton } from "./_components/customer-details-skeleton";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.Customers.Details");
  return { title: t("title"), robots: { index: false } };
}

export default function CustomerPage({
  params,
}: PageProps<"/[locale]/admin/customers/[customerId]">) {
  return (
    <div className="px-4 py-6 md:px-6 md:py-7">
      <Suspense
        fallback={
          <div className="flex flex-col gap-5">
            <Skeleton className="h-14 w-60" />
            <CustomerDetailsSkeleton />
          </div>
        }
      >
        {params.then(({ customerId }) => (
          <Customer customerId={customerId} />
        ))}
      </Suspense>
    </div>
  );
}

async function Customer({ customerId }: { customerId: string }) {
  const { id } = await getAdmin("customers.manage");
  const { timeZone, currency } = await getRestaurantSettings();
  return (
    <CustomerDetails
      key={customerId}
      customerId={customerId}
      userId={id}
      timeZone={timeZone}
      currency={currency}
    />
  );
}
