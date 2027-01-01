"use client";

import { cn } from "cn";
import { useTranslations } from "next-intl";
import { useQueryStates } from "nuqs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAdminOrderDetails } from "@/features/admin-orders/_hooks/use-admin-order-details";
import { getOrdersHref, ordersUrlParsers } from "@/features/admin-orders/_utils/orders-filters.utils";
import { ErrorBox } from "@/shared/components/error-box";
import { OrderStatusBadge } from "../../_components/order-status-badge";
import type { OrderDetailsProps } from "../_types/order-details.types";
import { OrderActions } from "./order-actions";
import { OrderActivityTimeline } from "./order-activity-timeline";
import { OrderCustomerInfo } from "./order-customer-info";
import { OrderDeliveryLocation } from "./order-delivery-location";
import { OrderDetailsHeader } from "./order-details-header";
import { OrderDetailsSkeleton } from "./order-details-skeleton";
import { OrderPrint } from "./order-print";
import { OrderItems } from "./order-items";
import { OrderPaymentSummary } from "./order-payment-summary";
import { OrderProblem } from "./order-problem";
import { OrderStatusBanner } from "./order-status-banner";
import { OrderTrip } from "./order-trip";

export function OrderDetails({
  userId,
  orderId,
  canCancel,
  canProcess,
  ...format
}: OrderDetailsProps) {
  const manual = useTranslations("Admin.Orders.Manual");
  const t = useTranslations("Admin.Orders.Details");
  // The list's filters, they came along in the URL
  const [url] = useQueryStates(ordersUrlParsers);
  const { data, error, isPending, isFetching, refetch } = useAdminOrderDetails({ userId, orderId });

  const backHref = getOrdersHref(url);
  // The order was there before and now it isn't, so what we still have is wrong
  const isGone = error?.cause === 404;
  const order = isGone ? undefined : data?.data;

  return (
    <div className="flex flex-col gap-5">
      <OrderDetailsHeader order={order} backHref={backHref} {...format} />

      {isPending && <OrderDetailsSkeleton />}
      {error && !order && <OrderProblem status={error.cause} onRetry={refetch} />}

      {order && (
        <>
          {error && (
            <div className="flex flex-wrap items-center gap-3">
              <ErrorBox error={t("Problems.refresh")} />
              <Button variant="outline" loading={isFetching} onClick={() => refetch()}>
                {t("Problems.retry")}
              </Button>
            </div>
          )}

          <div
            aria-busy={isFetching}
            // The delay hides the fade when a refresh is quick
            className={cn(
              "grid items-start gap-4 transition-opacity xl:grid-cols-[minmax(0,2.25fr)_minmax(0,1fr)]",
              isFetching && "opacity-60 delay-300",
            )}
          >
            <Card className="gap-0 p-4 md:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl leading-8 font-bold md:text-[22px]">{t("title")}</h2>
                <OrderStatusBadge status={order.status} />
              </div>
              <OrderStatusBanner order={order} {...format} />
              {!error && !isFetching && <OrderPrint order={order} {...format} />}
              {order.source && <p className="text-sm text-muted-foreground">
                {manual(order.source)} · {manual(order.customer.guest ? "guest" : "registered")}
                {order.operator && <> · <bdi>{order.operator.name}</bdi></>}
              </p>}
              <OrderCustomerInfo order={order} />
              <OrderItems order={order} {...format} />
              <OrderPaymentSummary order={order} {...format} />
              <OrderTrip userId={userId} order={order} canProcess={canProcess} {...format} />
              <OrderActions
                userId={userId}
                order={order}
                canCancel={canCancel}
                backHref={backHref}
                onRefresh={refetch}
                isRefreshing={isFetching}
                {...format}
              />
            </Card>

            <Card className="gap-0 p-4 pt-0 md:p-5 md:pt-0">
              <OrderDeliveryLocation address={order.deliveryAddress} />
              <OrderActivityTimeline order={order} {...format} />
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
