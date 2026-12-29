import { useId, useRef } from "react";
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
import { ErrorBox } from "@/shared/components/error-box";
import { useDriverPicker } from "../_hooks/use-driver-picker";
import type { DriverDialogProps } from "../_types/driver-dialog.types";
import { DriverList } from "./driver-list";
import { ltr } from "./order-details-header";

// The inside of the dialog for assign and reassign. Drivers load only while it's open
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
  const { confirmable, pagination } = picker;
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
        <div className="flex flex-col gap-2">
          <Label id={`${id}-label`} htmlFor={`${id}-search`}>
            {t("drivers.search")}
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

        <DriverList picker={picker} labelId={`${id}-label`} />
      </div>

      <Alert variant="info" role="note">
        <TriangleAlert aria-hidden="true" />
        <AlertTitle>{t("drivers.noteTitle")}</AlertTitle>
        <AlertDescription>{t("drivers.note")}</AlertDescription>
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
            disabled={isPending || !confirmable}
            // The focus stays on it while saving, and when the driver was refused
            focusableWhenDisabled
            onClick={() => confirmable && onConfirm(confirmable.id)}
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
