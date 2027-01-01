import { cn } from "cn";
import { Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { RadioGroupItem } from "@/components/ui/radio-group";
import type { DriverRowProps } from "../_types/driver-dialog.types";
import { getDriverCode } from "../_utils/driver-dialog.utils";

const badgeVariant = {
  AVAILABLE: "success",
  PREPARING: "warning",
  BUSY: "info",
  UNAVAILABLE: "neutral",
} as const;

export function DriverRow({
  driver,
  isSelected,
  isCurrent,
  onGo,
  isGoDisabled,
}: DriverRowProps) {
  const t = useTranslations("Admin.Orders.Details.Actions.drivers");
  const tDispatch = useTranslations("Admin.Orders.Dispatch");
  const canChoose = driver.canAssign && !isCurrent;
  // A trip that is still waiting. The order count alone doesn't say that
  const trip =
    driver.availability === "PREPARING" && driver.openTrip?.status === "PREPARING"
      ? driver.openTrip
      : null;

  return (
    // Go is outside the label, a button can't sit inside the control that chooses the driver
    <div
      className={cn(
        "flex flex-wrap items-center rounded-lg border border-transparent bg-background has-[[role=radio]:focus-visible]:border-ring has-[[role=radio]:focus-visible]:inset-ring-1 has-[[role=radio]:focus-visible]:inset-ring-ring",
        isSelected && "bg-cream",
      )}
    >
      <label
        className={cn(
          "relative flex min-w-0 flex-[1_1_18rem] flex-wrap items-center gap-x-4 gap-y-2 p-2.5",
          canChoose ? "cursor-pointer" : "cursor-not-allowed",
        )}
      >
        {/* The whole row is the control, so the small circle isn't needed */}
        <RadioGroupItem
          value={driver.id}
          disabled={!canChoose}
          className="absolute opacity-0!"
          // Arrow keys pressed on Go move to a radio, which would choose that driver
          onFocus={(event) => {
            const from = event.relatedTarget as HTMLElement | null;
            if (from?.dataset.go) event.preventBaseUIHandler();
          }}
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
      {onGo && trip && (
        <Button
          type="button"
          data-go={driver.id}
          className="ms-auto me-2.5 my-2.5 min-w-16"
          disabled={isGoDisabled}
          aria-label={tDispatch("goLabel", { name: driver.name })}
          onClick={() => onGo({ driverId: driver.id, tripId: trip.id })}
        >
          <Send aria-hidden="true" className="rtl:-scale-x-100" />
          {tDispatch("go")}
        </Button>
      )}
    </div>
  );
}
