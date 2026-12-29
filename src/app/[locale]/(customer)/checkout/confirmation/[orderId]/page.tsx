import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getUser } from "@/app/[locale]/(customer)/account/_services/account.service";
import { Skeleton } from "@/components/ui/skeleton";
import { customerOrderParamsSchema } from "@/shared/_schemas/customer-order.schema";
import { getCustomerOrderDetails } from "@/shared/_services/customer-order.service";
import { ServiceError } from "@/shared/_utils/service-error.utils";
import { OrderConfirmation } from "./_components/order-confirmation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("OrderConfirmationPage");
  return { title: t("metaTitle"), robots: { index: false } };
}

// Protected, customers only. getUser sends everyone else away
async function Confirmation({ params }: { params: Promise<{ orderId: string }> }) {
  const { id: customerId } = await getUser();
  const parsed = customerOrderParamsSchema.safeParse(await params);
  if (!parsed.success) notFound();

  const order = await getCustomerOrderDetails(customerId, parsed.data.orderId).catch((error) => {
    if (error instanceof ServiceError && error.code === "not-found") notFound();
    throw error;
  });

  return <OrderConfirmation order={order} />;
}

export default async function OrderConfirmationPage({
  params,
}: PageProps<"/[locale]/checkout/confirmation/[orderId]">) {
  const t = await getTranslations("OrderConfirmationPage");

  return (
    // The same side spaces as checkout
    <div className="px-4 py-6 md:px-7 md:py-10 xl:px-18">
      <Suspense
        fallback={
          <div role="status">
            <span className="sr-only">{t("loading")}</span>
            <Skeleton aria-hidden="true" className="h-86 w-full" />
          </div>
        }
      >
        <Confirmation params={params} />
      </Suspense>
    </div>
  );
}
