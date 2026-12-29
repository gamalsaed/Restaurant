import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getUser } from "@/app/[locale]/(customer)/account/_services/account.service";
import { Skeleton } from "@/components/ui/skeleton";
import { getRestaurantSettings } from "@/features/admin-orders/_services/restaurant-settings.service";
import { customerOrderParamsSchema } from "@/shared/_schemas/customer-order.schema";
import { getCustomerOrderDetails } from "@/shared/_services/customer-order.service";
import { ServiceError } from "@/shared/_utils/service-error.utils";
import { LiveOrderTracking } from "./_components/live-order-tracking";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("OrderTrackingPage");
  return { title: t("metaTitle"), robots: { index: false } };
}

// Protected, customers only. Read on every request, so it shows the status saved right now
async function Tracking({ params }: { params: Promise<{ orderId: string }> }) {
  const { id: customerId } = await getUser();
  const parsed = customerOrderParamsSchema.safeParse(await params);
  if (!parsed.success) notFound();

  const [order, { timeZone }] = await Promise.all([
    getCustomerOrderDetails(customerId, parsed.data.orderId).catch((error) => {
      if (error instanceof ServiceError && error.code === "not-found") notFound();
      throw error;
    }),
    getRestaurantSettings(),
  ]);

  return <LiveOrderTracking customerId={customerId} order={order} timeZone={timeZone} />;
}

export default async function OrderTrackingPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const t = await getTranslations("OrderTrackingPage");

  return (
    // The same side spaces as checkout
    <div className="px-4 py-6 md:px-7 md:py-10 xl:px-18">
      <div className="mx-auto max-w-324">
        <Suspense
          fallback={
            <div role="status">
              <span className="sr-only">{t("loading")}</span>
              <div aria-hidden="true" className="flex flex-col gap-4.5 md:gap-6">
                <div className="flex flex-col gap-4.5 md:gap-6">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-10 w-full max-w-100" />
                  <Skeleton className="h-5 w-full max-w-120" />
                </div>
                <div className="grid grid-cols-1 gap-4.5 lg:grid-cols-[minmax(0,68fr)_minmax(0,31fr)] lg:items-start lg:gap-6">
                  <Skeleton className="h-96 w-full" />
                  <Skeleton className="h-60 w-full" />
                </div>
              </div>
            </div>
          }
        >
          <Tracking params={params} />
        </Suspense>
      </div>
    </div>
  );
}
