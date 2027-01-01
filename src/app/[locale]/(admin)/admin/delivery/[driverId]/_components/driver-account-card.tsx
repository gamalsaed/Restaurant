import { AccountRecovery } from "../../../_components/account-recovery";
import { cn } from "cn";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { AccountAction } from "@/features/admin-customers/_types/admin-customers.types";
import { isAllowedFrom } from "@/features/admin-customers/_utils/customer.utils";
import type { AdminDriver } from "@/features/admin-drivers/_types/admin-drivers.types";
import { AccountBadge } from "../../../customers/_components/account-badge";
import type { AccountReview } from "../../../customers/[customerId]/_types/customer-details.types";
import type { DriverAccountCardProps } from "../_types/driver-details.types";
import { DriverAccountActionDialog } from "./driver-account-action-dialog";
import { EditDriverDialog } from "./edit-driver-dialog";

type Reason = "notManageable" | "notForStatus" | "activeDelivery" | "archivedEdit";

export function DriverAccountCard({ userId, driver, onReload, listHref }: DriverAccountCardProps) {
  const t = useTranslations("Admin.Drivers.Details.Account");
  const id = useId();
  const [review, setReview] = useState<AccountReview<AdminDriver>>();
  const [isOpen, setOpen] = useState(false);

  const status = driver.accountStatus;
  const isArchived = status === "ARCHIVED";
  const actions: AccountAction[] = ["suspend", "reactivate", "archive"];
  // Only an archived account has something to restore
  if (isArchived) actions.push("restore");

  const getReason = (action: AccountAction): Reason | undefined => {
    if (!driver.canManage) return "notManageable";
    if (!isAllowedFrom(action, status)) return "notForStatus";
    // A driver with an order in hand can't be stopped
    if (driver.activeCount > 0 && (action === "suspend" || action === "archive")) return "activeDelivery";
  };
  // Why a button is off. Still reachable with the keyboard, so the reason can be read
  const turnedOff = (reason: Reason) => ({
    disabled: true,
    focusableWhenDisabled: true,
    title: t(reason),
    "aria-describedby": `${id}-${reason}`,
  });
  // Written out too, so touch screens see them. The status one is clear from the badge
  const notes = new Set(actions.map(getReason).filter((reason) => reason !== "notForStatus"));
  if (isArchived) notes.add("archivedEdit");

  return (
    <Card className="items-start gap-0 p-4 md:p-5">
      <AccountBadge status={status} />
      <h2 className="mt-7 mb-5 text-xl leading-8 font-bold md:mt-10 md:mb-8 md:text-2xl md:leading-9">
        {t("title")}
      </h2>
      <p id={`${id}-notForStatus`} className="sr-only">
        {t("notForStatus")}
      </p>
      {[...notes].map(
        (reason) =>
          reason && (
            <p key={reason} id={`${id}-${reason}`} className="mb-3 text-[13px] text-muted-foreground">
              {t(reason)}
            </p>
          ),
      )}
      <div className="flex max-w-full flex-col items-start gap-2">
        {driver.canManage && driver.accountStatus === "ACTIVE" && (
          <AccountRecovery key={driver.email} email={driver.email} />
        )}
        <EditDriverDialog
          userId={userId}
          driver={driver}
          onReload={onReload}
          disabledProps={isArchived ? turnedOff("archivedEdit") : undefined}
        />
        {actions.map((name) => {
          const reason = getReason(name);
          return (
            <Button
              key={name}
              variant="outline"
              {...(reason && turnedOff(reason))}
              className={cn(
                "h-auto min-h-11 py-2 whitespace-normal",
                (name === "suspend" || name === "archive") && "border-destructive text-destructive",
                reason && "cursor-not-allowed opacity-60",
              )}
              onClick={() => {
                setReview({ action: name, reviewed: driver });
                setOpen(true);
              }}
            >
              {t(name)}
            </Button>
          );
        })}
      </div>
      <DriverAccountActionDialog
        userId={userId}
        driver={driver}
        onReload={onReload}
        listHref={listHref}
        review={review}
        onReview={(reviewed) => setReview((current) => current && { ...current, reviewed })}
        isOpen={isOpen}
        setOpen={setOpen}
      />
    </Card>
  );
}
