import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useOrderFormat } from "../_hooks/use-order-format";
import type { TripOrderProps } from "../_types/trip-actions.types";
import { ltr } from "./order-details-header";

// One order of a delivery trip, in the departure dialog and on the driver's page
export function TripOrder({ order, href, children, ...format }: TripOrderProps) {
  const t = useTranslations("Admin.Orders.Dispatch");
  const { price } = useOrderFormat(format);
  const name = t.rich("order", { number: String(order.number), ltr });

  return (
    <li className="rounded-lg bg-background p-2.5 text-xs leading-5 text-muted-foreground">
      <p className="flex flex-wrap justify-between gap-x-4 text-sm font-bold text-foreground">
        {href ? (
          <Link
            href={href}
            className="rounded-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {name}
          </Link>
        ) : (
          <span>{name}</span>
        )}
        <span>{price(order.total)}</span>
      </p>
      <p dir="auto" className="wrap-anywhere">
        {order.address
          ? [order.address.zoneName, order.address.formattedAddress, order.address.landmark]
              .filter(Boolean)
              .join(" · ")
          : t("noAddress")}
      </p>
      <p>{t("cash", { amount: price(order.cashToCollect) })}</p>
      {children}
    </li>
  );
}
