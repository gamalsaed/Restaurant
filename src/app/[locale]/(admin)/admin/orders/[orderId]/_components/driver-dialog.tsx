import { useId, useRef, useState } from "react";
import { Search, TriangleAlert, Truck, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { optionalReasonSchema } from "@/features/admin-orders/_schemas/admin-order-actions.schema";
import { ErrorBox } from "@/shared/components/error-box";
import { useDriverPicker } from "../_hooks/use-driver-picker";
import type { DriverDialogProps } from "../_types/driver-dialog.types";
import { getDriverCode } from "../_utils/driver-dialog.utils";
import { DriverList } from "./driver-list";
import { ltr } from "./order-details-header";
import { OrderReasonField } from "./order-reason-field";

// The inside of the dialog for every action that picks a driver. Drivers load only while it's open
export function DriverDialog({
  action,
  userId,
  order,
  onConfirm,
  isPending,
  error,
  refusal,
  isOutdated,
  onRefresh,
  isRefreshing,
}: DriverDialogProps) {
  const t = useTranslations("Admin.Orders.Details.Actions");
  const picker = useDriverPicker({ userId, orderId: order.id, refusal });
  const id = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const [reason, setReason] = useState("");
  const { confirmable, pagination } = picker;
  const isReplacing = action === "replace-driver";
  const currentDriver = isReplacing ? order.deliveryAttempts.at(-1)?.driver : undefined;
  // The same rules the API checks it with
  const reasonProblem = optionalReasonSchema.safeParse(reason).error?.issues[0]?.code;
  const isLoadingDrivers = picker.isFetching || picker.isWaiting;

  function getStatus() {
    if (isLoadingDrivers) return t("drivers.loading");
    if (picker.isError || !pagination) return "";
    return t("drivers.found", { count: pagination.total });
  }

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div>
        <AlertDialogTitle className="text-xl leading-8 md:text-[22px]">
          {t(`dialogs.${action}.title`)}
        </AlertDialogTitle>
        <AlertDialogDescription>
          {t.rich("orderNumber", { number: String(order.number), ltr })}
        </AlertDialogDescription>
      </div>

      {/* What is being saved shouldn't change on the screen */}
      <div inert={isPending} className="flex min-w-0 flex-col gap-4">
        {currentDriver && (
          <dl className="rounded-lg bg-background p-2.5 text-xs text-muted-foreground">
            <dt>{t("drivers.currentDriver")}</dt>
            <dd className="text-sm font-bold wrap-anywhere text-foreground">
              <bdi>{currentDriver.name}</bdi> · <span dir="ltr">{getDriverCode(currentDriver.number)}</span>
            </dd>
          </dl>
        )}

        <div className="flex flex-col gap-2">
          <Label id={`${id}-label`} htmlFor={`${id}-search`}>
            {t(isReplacing ? "drivers.searchReplacement" : "drivers.search")}
          </Label>
          <InputGroup>
            <InputGroupInput
              ref={searchRef}
              id={`${id}-search`}
              value={picker.searchInput}
              onChange={(event) => picker.setSearchInput(event.target.value)}
              placeholder={t("drivers.searchPlaceholder")}
              dir={picker.searchInput ? "auto" : undefined}
              autoComplete="off"
              enterKeyHint="search"
              className="px-3! text-ellipsis rtl:text-right"
            />
            <InputGroupAddon align="inline-end">
              {picker.searchInput && (
                <InputGroupButton
                  size="icon-sm"
                  className="min-w-0 text-muted-foreground"
                  aria-label={t("drivers.clearSearch")}
                  onClick={() => {
                    picker.setSearchInput("");
                    searchRef.current?.focus();
                  }}
                >
                  <X aria-hidden="true" />
                </InputGroupButton>
              )}
              {isLoadingDrivers ? <Spinner aria-hidden="true" /> : <Search aria-hidden="true" />}
            </InputGroupAddon>
          </InputGroup>
        </div>
        <p role="status" className="sr-only">
          {getStatus()}
        </p>

        <DriverList picker={picker} labelId={`${id}-label`} currentDriverId={currentDriver?.id} />

        {isReplacing && (
          <OrderReasonField
            label={t("optionalReason")}
            length={reason.trim().length}
            problem={reasonProblem}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder={t("dialogs.replace-driver.placeholder")}
          />
        )}
      </div>

      <Alert variant="info" role="note">
        <TriangleAlert aria-hidden="true" />
        <AlertTitle>
          {t(isReplacing ? "dialogs.replace-driver.noteTitle" : "drivers.noteTitle")}
        </AlertTitle>
        <AlertDescription>
          {t(isReplacing ? "dialogs.replace-driver.note" : "drivers.note")}
        </AlertDescription>
      </Alert>

      <ErrorBox error={error ?? (picker.wasDropped ? t("drivers.dropped") : undefined)} />

      <div className="flex flex-wrap gap-3">
        {isOutdated && !isPending ? (
          <Button loading={isRefreshing} focusableWhenDisabled onClick={onRefresh}>
            {t("check")}
          </Button>
        ) : (
          <Button
            loading={isPending}
            disabled={isPending || !confirmable || !!reasonProblem}
            // The focus stays on it while saving, and when the driver was refused
            focusableWhenDisabled
            onClick={() => {
              if (!confirmable || reasonProblem) return;
              onConfirm(confirmable.id, reason.trim() || undefined);
            }}
          >
            {!isPending && <Truck aria-hidden="true" />}
            {t(`dialogs.${action}.confirm`)}
          </Button>
        )}
        <AlertDialogCancel disabled={isPending}>{t("back")}</AlertDialogCancel>
      </div>
    </div>
  );
}
