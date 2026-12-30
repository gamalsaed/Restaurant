import type { ReactNode } from "react";
import { cn } from "cn";
import { ChevronLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { useOrderFormat } from "../_hooks/use-order-format";
import type { OrderDetailsHeaderProps } from "../_types/order-details.types";
import { getOrderState } from "../_utils/order-details.utils";

// Without it "#1042" shows as "1042#" in Arabic
export const ltr = (chunks: ReactNode) => <span dir="ltr">{chunks}</span>;

export function OrderDetailsHeader({ order, backHref, ...settings }: OrderDetailsHeaderProps) {
  const t = useTranslations("Admin.Orders.Details");
  const format = useOrderFormat(settings);

  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-2xl leading-9 font-bold">
          {order
            ? t.rich(`headings.${getOrderState(order)}`, { number: String(order.number), ltr })
            : t("title")}
        </h1>
        {order && (
          <p className="text-[13px] leading-5 text-muted-foreground">
            {t.rich("subtitle", {
              number: String(order.number),
              date: format.dateTime(order.createdAt),
              ltr,
            })}
          </p>
        )}
      </div>
      <Link href={backHref} className={cn(buttonVariants({ variant: "outline" }))}>
        <ChevronLeft aria-hidden="true" />
        {t("backToOrders")}
      </Link>
    </div>
  );
}
