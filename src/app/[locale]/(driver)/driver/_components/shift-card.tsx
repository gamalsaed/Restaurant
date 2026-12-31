import { Check, Clock, Minus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { useDriverAccount } from "../../_hooks/use-driver-queries";

const states = {
  AVAILABLE: { variant: "success", Icon: Check },
  BUSY: { variant: "info", Icon: Clock },
  UNAVAILABLE: { variant: "neutral", Icon: Minus },
} as const;

export function ShiftCard({ userId }: { userId: string }) {
  const t = useTranslations("Driver");
  const { data: account, error } = useDriverAccount(userId);

  // The orders matter more, so they stay without it
  if (!account) return error ? null : <Skeleton className="h-34 w-full rounded-xl" />;

  const { variant, Icon } = states[account.availability];

  return (
    <section className="rounded-xl bg-sidebar p-4.5 text-sidebar-foreground">
      <p className="text-xs font-bold text-sand">{t("home.shift")}</p>
      <p className="mt-1 text-xl font-bold wrap-anywhere">{t("home.hello", { name: account.name })}</p>
      <div className="mt-3.5 flex items-center justify-between gap-3">
        <Badge variant={variant}>
          <Icon aria-hidden="true" />
          {t(`availability.states.${account.availability}`)}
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
