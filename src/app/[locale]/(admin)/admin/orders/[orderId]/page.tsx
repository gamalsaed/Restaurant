import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { Skeleton } from "@/components/ui/skeleton";
import { getRestaurantSettings } from "@/features/admin-orders/_services/restaurant-settings.service";
import { can } from "@/lib/permissions";
import { getAdmin } from "../../../_services/admin.service";
import { OrderDetails } from "./_components/order-details";
import { OrderDetailsSkeleton } from "./_components/order-details-skeleton";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.Orders.Details");
  return { title: t("title"), robots: { index: false } };
}

export default function OrderPage({ params }: PageProps<"/[locale]/admin/orders/[orderId]">) {
  return (
    <div className="px-4 py-6 md:px-6 md:py-7">
      <Suspense
        fallback={
          <div className="flex flex-col gap-5">
            <Skeleton className="h-14 w-60" />
            <OrderDetailsSkeleton />
          </div>
        }
      >
        {params.then(({ orderId }) => (
          <Order orderId={orderId} />
        ))}
      </Suspense>
    </div>
  );
}

async function Order({ orderId }: { orderId: string }) {
  const { id, role } = await getAdmin("orders.view");
  const { timeZone, currency } = await getRestaurantSettings();
  return (
    <OrderDetails
      key={orderId}
      orderId={orderId}
      userId={id}
      canCancel={can(role, "orders.cancel")}
      canProcess={can(role, "orders.process")}
      timeZone={timeZone}
      currency={currency}
    />
  );
}
