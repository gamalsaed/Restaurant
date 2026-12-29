import type { ComponentProps } from "react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import type { OrderStatus } from "@/generated/prisma/enums";

const variants: Record<OrderStatus, ComponentProps<typeof Badge>["variant"]> = {
  PENDING: "warning",
  IN_PROGRESS: "info",
  OUT_FOR_DELIVERY: "info",
  DELIVERED: "success",
  FAILED_DELIVERY: "error",
  REJECTED: "error",
  CANCELLED: "error",
};

// The admin's compact version. Customers see the one with icons in src/shared/components
export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const t = useTranslations("OrderStatus");

  return (
    <Badge variant={variants[status]} className="h-6 rounded-md px-2">
      <span aria-hidden="true" className="size-1.25 rounded-full bg-current" />
      {t(status)}
    </Badge>
  );
}
