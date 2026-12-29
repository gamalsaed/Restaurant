import type { ComponentProps } from "react";
import { Check, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useOrderFormat } from "../_hooks/use-order-format";
import type { OrderSectionProps } from "../_types/order-details.types";
import { getOrderState, getReason } from "../_utils/order-details.utils";

type Banner = {
  variant: ComponentProps<typeof Alert>["variant"];
  title: string;
  // The empty ones are left out
  facts: (string | null | undefined | false)[];
};

// What the saved order says, not what the admin just did
export function OrderStatusBanner({ order, ...settings }: OrderSectionProps) {
  const t = useTranslations("Admin.Orders.Details.Banner");
  const tFailure = useTranslations("Admin.Orders.Details.failureReasons");
  const format = useOrderFormat(settings);

  const { driver } = order;
  const latest = order.deliveryAttempts.at(-1);
  const driverName = driver && t("driver", { name: driver.name });

  function getBanner(): Banner | null {
    switch (getOrderState(order)) {
      case "PENDING":
        // The badge already says it's waiting
        return null;
      case "IN_PROGRESS":
        return { variant: "success", title: t("accepted"), facts: [t("preparing")] };
      case "OUT_FOR_DELIVERY":
      case "REASSIGNED": {
        const isActive = driver?.attemptStatus === "ASSIGNED";
        return {
          variant: "success",
          title: t(getOrderState(order) === "REASSIGNED" ? "reassigned" : "onTheWay"),
          facts: [
            isActive && driverName,
            isActive && latest && t("assignedAt", { date: format.dateTime(latest.assignedAt) }),
          ],
        };
      }
      case "DELIVERED": {
        const isDelivered = driver?.attemptStatus === "DELIVERED";
        const date = order.deliveredAt ?? (isDelivered ? latest?.completedAt : null);
        return {
          variant: "success",
          title: t("delivered"),
          facts: [
            date && t("deliveredAt", { date: format.dateTime(date) }),
            isDelivered && driverName,
          ],
        };
      }
      case "FAILED_DELIVERY":
        // This failure was already dealt with, so it isn't waiting for anyone
        if (latest?.resolution) return null;
        return {
          variant: "destructive",
          title: latest?.failureReason ? tFailure(latest.failureReason) : t("failed"),
          facts: [
            driverName,
            latest?.completedAt && t("failedAt", { date: format.dateTime(latest.completedAt) }),
            latest?.failureNote && t("note", { note: latest.failureNote }),
          ],
        };
      case "FAILURE_CLOSED":
        return {
          variant: "warning",
          title: t("closed"),
          facts: [
            latest?.failureReason && tFailure(latest.failureReason),
            latest?.resolvedAt && t("closedAt", { date: format.dateTime(latest.resolvedAt) }),
            latest?.resolutionNote && t("note", { note: latest.resolutionNote }),
          ],
        };
      case "REJECTED":
      case "CANCELLED": {
        const reason = getReason(order, order.status === "REJECTED" ? "REJECTED" : "CANCELLED");
        return {
          variant: "destructive",
          title: t(order.status === "REJECTED" ? "rejected" : "cancelled"),
          facts: [reason && t("reason", { reason })],
        };
      }
    }
  }

  const banner = getBanner();
  if (!banner) return null;

  const facts = banner.facts.filter((fact) => typeof fact === "string" && fact);
  return (
    // It's part of the page, so screen readers shouldn't interrupt for it
    <Alert variant={banner.variant} role="note" className="mt-3">
      {banner.variant === "success" ? (
        <Check aria-hidden="true" />
      ) : (
        <TriangleAlert aria-hidden="true" />
      )}
      <AlertTitle>{banner.title}</AlertTitle>
      {facts.length > 0 && (
        <AlertDescription className="wrap-anywhere">{facts.join(" · ")}</AlertDescription>
      )}
    </Alert>
  );
}
