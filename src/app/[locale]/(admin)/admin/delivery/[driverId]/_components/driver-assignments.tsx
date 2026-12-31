import { useTranslations } from "next-intl";
import { defaultFilters, getOrderHref } from "@/features/admin-orders/_utils/orders-filters.utils";
import { Link } from "@/i18n/navigation";
import { OrderSection } from "../../../orders/[orderId]/_components/order-section";
import { useOrderFormat } from "../../../orders/[orderId]/_hooks/use-order-format";
import { AvailabilityBadge } from "../../_components/availability-badge";
import type { DriverAssignmentsProps } from "../_types/driver-details.types";

export function DriverAssignments({ driver, children, ...settings }: DriverAssignmentsProps) {
  const t = useTranslations("Admin.Drivers.Details.Assignments");
  const format = useOrderFormat(settings);
  const { availability, activeAssignments } = driver;

  return (
    <OrderSection title={t("title")}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-muted-foreground">{t("availability")}</span>
        <AvailabilityBadge availability={availability} />
      </div>

      {activeAssignments.length === 0 ? (
        <p className="mt-3 text-muted-foreground">{t("none")}</p>
      ) : (
        <ul aria-label={t("active")} className="mt-3 flex flex-col gap-1">
          {activeAssignments.map((assignment) => (
            <li key={assignment.attemptId}>
              <Link
                href={getOrderHref(assignment.orderId, defaultFilters)}
                className="-mx-2 flex flex-wrap items-center justify-between gap-x-6 rounded-md px-2 py-1 outline-none hover:bg-cream focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="font-bold">
                  {t("order")} <span dir="ltr">#{assignment.orderNumber}</span>
                </span>
                <span className="text-muted-foreground">
                  {t("assignedAt", { date: format.dateTime(assignment.assignedAt) })}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {children}
    </OrderSection>
  );
}
