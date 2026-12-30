import { cn } from "cn";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { RadioGroupItem } from "@/components/ui/radio-group";
import type { DriverRowProps } from "../_types/driver-dialog.types";
import { getDriverCode } from "../_utils/driver-dialog.utils";

const badgeVariant = { AVAILABLE: "success", BUSY: "warning", UNAVAILABLE: "neutral" } as const;

export function DriverRow({ driver, isSelected, isCurrent }: DriverRowProps) {
  const t = useTranslations("Admin.Orders.Details.Actions.drivers");
  const canChoose = driver.canAssign && !isCurrent;

  return (
    <label
      className={cn(
        "relative flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-transparent bg-background p-2.5 has-focus-visible:border-ring has-focus-visible:inset-ring-1 has-focus-visible:inset-ring-ring",
        isSelected && "bg-cream",
        canChoose ? "cursor-pointer" : "cursor-not-allowed",
      )}
    >
      {/* The whole row is the control, so the small circle isn't needed */}
      <RadioGroupItem
        value={driver.id}
        disabled={!canChoose}
        className="absolute opacity-0!"
      />
      <span className="flex min-w-36 flex-1 flex-col text-xs leading-5 text-muted-foreground">
        <span className="text-sm font-bold wrap-anywhere text-foreground">
          <bdi>{driver.name}</bdi>
          {isSelected && ` · ${t("selected")}`}
        </span>
        <span>
          {driver.phone && (
            <>
              <span dir="ltr" className="font-bold">
                {driver.phone}
              </span>
              {" · "}
            </>
          )}
          <span dir="ltr">{getDriverCode(driver.number)}</span>
        </span>
        {!canChoose && <span>{t(isCurrent ? "currentDriver" : "cannotAssign")}</span>}
      </span>
      <span className="flex flex-col items-start gap-1 text-xs text-muted-foreground">
        <Badge variant={badgeVariant[driver.availability]}>
          <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
          {t(`availability.${driver.availability}`)}
        </Badge>
        {t("activeOrders", { count: driver.activeOrders })}
      </span>
      {canChoose && !isSelected && (
        <span
          aria-hidden="true"
          className={cn(buttonVariants({ variant: "outline" }), "min-w-16")}
        >
          {t("select")}
        </span>
      )}
    </label>
  );
}
