import { Clock } from "lucide-react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import type { DriverHistoryItem } from "@/shared/_types/driver-orders.types";
import { OrderStatusBadge } from "@/shared/components/order-status-badge";
import { useDriverFormat } from "../../../_hooks/use-driver-format";
import type { DriverFormat } from "../../../_types/driver.types";

export function HistoryCard({ item, ...settings }: DriverFormat & { item: DriverHistoryItem }) {
  const t = useTranslations("Driver");
  const format = useDriverFormat(settings);

  return (
    <Card className="gap-2 px-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-base font-bold">
          <bdi>#B-{item.orderNumber}</bdi>
        </h3>
        <OrderStatusBadge status={item.status === "DELIVERED" ? "DELIVERED" : "FAILED_DELIVERY"} />
      </div>
      <p className="flex items-start gap-2 text-muted-foreground">
        <Clock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <span className="min-w-0 wrap-anywhere">
          <bdi>{item.customerName}</bdi>
          {item.completedAt && <> · {format.time(item.completedAt)}</>}
        </span>
      </p>
      <p className="font-bold wrap-anywhere">
        {item.status === "DELIVERED"
          ? t("history.collected", { amount: format.price(item.collected) })
          : t(`failureReasons.${item.failureReason ?? "OTHER"}`)}
      </p>
    </Card>
  );
}
