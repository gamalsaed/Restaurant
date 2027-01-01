import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useAdminOrderDetails } from "@/features/admin-orders/_hooks/use-admin-order-details";
import { OrderCustomerInfo } from "../[orderId]/_components/order-customer-info";
import { OrderItems } from "../[orderId]/_components/order-items";
import { OrderPaymentSummary } from "../[orderId]/_components/order-payment-summary";
import type { RestaurantFormat } from "../[orderId]/_types/order-details.types";
import { OrderStatusBadge } from "./order-status-badge";

type PreviewProps = RestaurantFormat & {
  number: number;
  userId: string;
  orderId: string;
  onView: (id: string) => void;
};

export function OrderPreview(props: PreviewProps) {
  const t = useTranslations("Admin.Tools");
  return (
    <Dialog>
      <DialogTrigger className="h-9 rounded-md border px-2 text-xs font-bold hover:bg-muted"
        aria-label={t("preview") + " #" + props.number}>
        {t("preview")}
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogTitle>{t("preview")} <bdi>#{props.number}</bdi></DialogTitle>
        <PreviewBody {...props} />
      </DialogContent>
    </Dialog>
  );
}

function PreviewBody({ userId, orderId, onView, currency, timeZone }: PreviewProps) {
  const t = useTranslations("Admin.Tools");
  const format = useFormatter();
  const query = useAdminOrderDetails({ userId, orderId });
  const order = query.data?.data;
  if (query.error) return <Button onClick={() => query.refetch()}>{t("retry")}</Button>;
  if (!order) return <p role="status">{t("loading")}</p>;
  return (
    <div className="min-w-0 wrap-anywhere">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <OrderStatusBadge status={order.status} />
        {format.dateTime(new Date(order.createdAt), { dateStyle: "medium", timeStyle: "short", timeZone })}
      </div>
      <OrderCustomerInfo order={order} />
      <p><bdi>{order.deliveryAddress?.formattedAddress}</bdi></p>
      <OrderItems order={order} currency={currency} timeZone={timeZone} />
      <OrderPaymentSummary order={order} currency={currency} timeZone={timeZone} />
      <Button className="w-full" onClick={() => onView(orderId)}>{t("open")}</Button>
    </div>
  );
}
