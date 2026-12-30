import { cn } from "cn";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { AccountAction } from "@/features/admin-customers/_types/admin-customers.types";
import { AccountBadge } from "../../../customers/_components/account-badge";
import type { DriverAccountCardProps } from "../_types/driver-details.types";

export function DriverAccountCard({ status }: DriverAccountCardProps) {
  const t = useTranslations("Admin.Drivers.Details.Account");
  const reasonId = useId();

  const actions: ("edit" | AccountAction)[] = ["edit", "suspend", "reactivate", "archive"];
  // Only an archived account has something to restore
  if (status === "ARCHIVED") actions.push("restore");

  return (
    <Card className="items-start gap-0 p-4 md:p-5">
      <AccountBadge status={status} />
      <h2 className="mt-7 mb-5 text-xl leading-8 font-bold md:mt-10 md:mb-8 md:text-2xl md:leading-9">
        {t("title")}
      </h2>
      {/* Managing drivers isn't built yet. Written out, so touch screens see why the buttons are off */}
      <p id={reasonId} className="mb-3 text-[13px] text-muted-foreground">
        {t("unavailable")}
      </p>
      <div className="flex max-w-full flex-col items-start gap-2">
        {actions.map((name) => (
          <Button
            key={name}
            variant={name === "edit" ? "default" : "outline"}
            disabled
            focusableWhenDisabled
            aria-describedby={reasonId}
            className={cn(
              "h-auto min-h-11 cursor-not-allowed py-2 whitespace-normal opacity-60",
              (name === "suspend" || name === "archive") && "border-destructive text-destructive",
            )}
          >
            {t(name)}
          </Button>
        ))}
      </div>
    </Card>
  );
}
