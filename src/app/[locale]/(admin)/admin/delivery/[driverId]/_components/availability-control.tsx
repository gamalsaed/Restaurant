import { useTranslations } from "next-intl";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useDriverAvailability } from "@/features/admin-drivers/_hooks/use-driver-availability";
import { DriverManageError } from "@/features/admin-drivers/_services/admin-drivers-client.service";
import { ErrorBox } from "@/shared/components/error-box";
import type { AvailabilityControlProps } from "../_types/driver-details.types";

// 401, 403 and 404 aren't here, the page itself changes for those
function getProblem(error: Error) {
  if (error.cause === 401 || error.cause === 403 || error.cause === 404) return undefined;
  if (error.cause === 400 || error.cause === 415) return "invalid";
  // Without an answer, or with a broken one, it may have been saved
  if (!(error instanceof DriverManageError)) return "unknown";
  if (error.code === "DRIVER_CHANGED") return "changed";
  return error.code === "DRIVER_NOT_ACTIVE" ? "notActive" : "failed";
}

// The driver's switch. The badge above also counts the account and the orders in hand
export function AvailabilityControl({ userId, driver, onReload }: AvailabilityControlProps) {
  const t = useTranslations("Admin.Drivers.Details.Availability");
  const id = useId();
  const [isChecking, setChecking] = useState(false);
  const isSaving = useRef(false);
  const { mutate, isPending, error, reset } = useDriverAvailability(userId, driver.id);

  // Next.js keeps this page when the admin leaves, so make it ready for next time
  useLayoutEffect(() => {
    return () => {
      isSaving.current = false;
      reset();
    };
  }, [reset]);

  const isOn = driver.isAvailable;
  const isActive = driver.accountStatus === "ACTIVE";
  const problem = error ? getProblem(error) : undefined;
  // Nothing is sent again before we know what was saved
  const needsCheck = problem === "unknown" || problem === "failed";
  const hint = !isActive
    ? "inactiveHint"
    : !isOn
      ? "offHint"
      : driver.activeCount > 0
        ? "busyHint"
        : "onHint";

  function toggle() {
    // Two quick clicks can both arrive before the button is disabled
    if (isSaving.current) return;
    isSaving.current = true;
    const isAvailable = !isOn;
    mutate(
      { isAvailable, expected: { availabilityVersion: driver.availabilityVersion } },
      {
        onSuccess: () => toast.success(t(isAvailable ? "success.on" : "success.off")),
        onSettled: () => {
          isSaving.current = false;
        },
      },
    );
  }

  async function check() {
    setChecking(true);
    const latest = await onReload();
    setChecking(false);
    // If it failed, the admin can try again
    if (latest) reset();
  }

  return (
    <div className="mt-4 flex flex-col items-start gap-2 border-t pt-4">
      <p className="flex w-full flex-wrap items-center justify-between gap-3">
        <span className="text-muted-foreground">{t("title")}</span>
        <span className="font-bold">{t(isOn ? "on" : "off")}</span>
      </p>
      <p id={`${id}-hint`} className="text-[13px] text-muted-foreground">
        {t(hint)}
      </p>
      <ErrorBox error={problem && t(`errors.${problem}`)} />
      {needsCheck ? (
        <Button type="button" variant="outline" loading={isChecking} focusableWhenDisabled onClick={check}>
          {t("check")}
        </Button>
      ) : (
        <Button
          type="button"
          variant="outline"
          className="h-auto min-h-11 py-2 whitespace-normal"
          loading={isPending}
          disabled={!isActive}
          focusableWhenDisabled
          aria-describedby={`${id}-hint`}
          onClick={toggle}
        >
          {t(isOn ? "turnOff" : "turnOn")}
        </Button>
      )}
    </div>
  );
}
