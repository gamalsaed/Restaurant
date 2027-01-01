import { AccountRecovery } from "../../../_components/account-recovery";
import { cn } from "cn";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { AccountAction } from "@/features/admin-customers/_types/admin-customers.types";
import { canChangeAccount } from "@/features/admin-customers/_utils/customer.utils";
import { AccountBadge } from "../../_components/account-badge";
import type { AccountReview, CustomerAccountCardProps } from "../_types/customer-details.types";
import { AccountActionDialog } from "./account-action-dialog";
import { EditCustomerDialog } from "./edit-customer-dialog";

const danger = "border-destructive text-destructive";
const wrapping = "h-auto min-h-11 py-2 whitespace-normal";
const off = "cursor-not-allowed opacity-60";

export function CustomerAccountCard({
  userId,
  customer,
  onReload,
  listHref,
}: CustomerAccountCardProps) {
  const t = useTranslations("Admin.Customers.Details.Account");
  const id = useId();
  const [review, setReview] = useState<AccountReview>();
  const [isOpen, setOpen] = useState(false);

  const isArchived = customer.accountStatus === "ARCHIVED";
  const actions: AccountAction[] = ["suspend", "reactivate", "archive"];
  // Only an archived account has something to restore
  if (isArchived) actions.push("restore");

  // Why a button is off. Still reachable with the keyboard, so the reason can be read
  const turnedOff = (reason: "notForStatus" | "notManageable") => ({
    disabled: true,
    focusableWhenDisabled: true,
    title: t(reason),
    "aria-describedby": `${id}-${reason}`,
  });

  return (
    <Card className="items-start gap-0 p-4 md:p-5">
      <AccountBadge status={customer.accountStatus} />
      <h2 className="mt-7 mb-5 text-xl leading-8 font-bold md:mt-10 md:mb-8 md:text-2xl md:leading-9">
        {t("title")}
      </h2>
      <p id={`${id}-notForStatus`} className="sr-only">
        {t("notForStatus")}
      </p>
      {!customer.canManage && (
        <p id={`${id}-notManageable`} className="mb-3 text-[13px] text-muted-foreground">
          {t("notManageable")}
        </p>
      )}
      <div className="flex max-w-full flex-col items-start gap-2">
        {customer.canManage && customer.accountStatus === "ACTIVE" && (
          <AccountRecovery key={customer.email} email={customer.email} />
        )}
        <EditCustomerDialog
          userId={userId}
          customer={customer}
          onReload={onReload}
          disabledProps={
            !customer.canManage
              ? turnedOff("notManageable")
              : isArchived
                ? turnedOff("notForStatus")
                : undefined
          }
        />
        {actions.map((name) => {
          const isAllowed = canChangeAccount(name, customer);
          const isDanger = name === "suspend" || name === "archive";
          return (
            <Button
              key={name}
              variant="outline"
              {...(isAllowed
                ? undefined
                : turnedOff(customer.canManage ? "notForStatus" : "notManageable"))}
              className={cn(wrapping, isDanger && danger, !isAllowed && off)}
              onClick={() => {
                setReview({ action: name, reviewed: customer });
                setOpen(true);
              }}
            >
              {t(name)}
            </Button>
          );
        })}
      </div>
      <AccountActionDialog
        userId={userId}
        customer={customer}
        review={review}
        onReview={(reviewed) => setReview((current) => current && { ...current, reviewed })}
        isOpen={isOpen}
        setOpen={setOpen}
        onReload={onReload}
        listHref={listHref}
      />
    </Card>
  );
}
