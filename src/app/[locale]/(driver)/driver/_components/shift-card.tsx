import { Check, Clock, Minus, Truck } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import type { DriverOrders } from "@/shared/_types/driver-orders.types";
import { useDriverAccount } from "../../_hooks/use-driver-queries";

const states = {
  AVAILABLE: { variant: "success", Icon: Check },
  PREPARING: { variant: "warning", Icon: Clock },
  ON_THE_WAY: { variant: "info", Icon: Truck },
  UNAVAILABLE: { variant: "neutral", Icon: Minus },
} as const;

// orders is the dashboard's live answer, newer than the account once it arrived
export function ShiftCard({ userId, orders }: { userId: string; orders?: DriverOrders }) {
  const t = useTranslations("Driver");
  const { data: account, error } = useDriverAccount(userId);

  // The orders matter more, so they stay without it
  if (!account) return error ? null : <Skeleton className="h-34 w-full rounded-xl" />;

  const { state, isAvailable } = orders ?? account;
  const { variant, Icon } = states[state];

  return (
    <section className="rounded-xl bg-sidebar p-4.5 text-sidebar-foreground">
      <p className="text-xs font-bold text-sand">{t("home.shift")}</p>
      <p className="mt-1 text-xl font-bold wrap-anywhere">{t("home.hello", { name: account.name })}</p>
      {/* They still have work, so the badge shows that and the switch is said apart */}
      {!isAvailable && state !== "UNAVAILABLE" && (
        <p className="mt-2 text-sm text-sand">{t("availability.offWhileWorking")}</p>
      )}
      <div className="mt-3.5 flex items-center justify-between gap-3">
        <Badge variant={variant}>
          <Icon aria-hidden="true" />
          {t(`availability.states.${state}`)}
        </Badge>
        <Link
          href="/driver/account/availability"
          aria-label={t("home.changeAvailability")}
          className={buttonVariants({ variant: "outline", className: "min-w-0" })}
        >
          {t("home.change")}
        </Link>
      </div>
    </section>
  );
}
