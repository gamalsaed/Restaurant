import { cn } from "cn";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { CustomerProfileChanges } from "@/features/admin-customers/_types/admin-customers.types";
import { useUpdateDriver } from "@/features/admin-drivers/_hooks/use-update-driver";
import { DriverEditError } from "@/features/admin-drivers/_services/admin-drivers-client.service";
import type { AdminDriver } from "@/features/admin-drivers/_types/admin-drivers.types";
import { ErrorBox } from "@/shared/components/error-box";
import type { EditDriverDialogProps, OpenedDriver } from "../_types/driver-details.types";
import { EditDriverForm } from "./edit-driver-form";

// 401, 403 and 404 aren't here, the page itself changes for those
function getProblem(error: Error) {
  if (error.cause === 400 || error.cause === 415) return "invalid";
  // Without a status there was no answer, so it may have been saved
  return error.cause ? "failed" : "unknown";
}

const getCode = (error: Error | null) =>
  error instanceof DriverEditError ? error.code : undefined;

export function EditDriverDialog({
  userId,
  driver,
  onReload,
  disabledProps,
}: EditDriverDialogProps) {
  const t = useTranslations("Admin.Drivers.Details.Edit");
  const tActions = useTranslations("Admin.Drivers.Details.Account");
  const [isOpen, setOpen] = useState(false);
  // The copy being edited. It only changes when the admin opens or reloads the form
  const [opened, setOpened] = useState<OpenedDriver>();
  const [isReloading, setReloading] = useState(false);
  const isSaving = useRef(false);
  const { mutate, isPending, isSuccess, error, reset } = useUpdateDriver(userId, driver.id);

  // Next.js keeps this page when the admin leaves, so make it ready for next time
  useLayoutEffect(() => {
    return () => {
      isSaving.current = false;
      reset();
      setOpen(false);
    };
  }, [reset]);

  const start = ({ name, phoneNumber, version }: AdminDriver) =>
    setOpened((current) => ({
      // A new form, even when the account's version is the same
      key: (current?.key ?? 0) + 1,
      version,
      profile: { name, phoneNumber },
    }));

  const isConflict = getCode(error) === "DRIVER_CHANGED";
  // Not while saving or after it, our own change would look like someone else's
  const isStale =
    !isPending &&
    !isSuccess &&
    opened !== undefined &&
    (isConflict || driver.version !== opened.version);
  const problem =
    error && !isConflict && error.cause !== 401 && error.cause !== 403 && error.cause !== 404
      ? getProblem(error)
      : undefined;

  function close(message: string) {
    setOpen(false);
    toast.error(message);
  }

  function save(changes: CustomerProfileChanges) {
    // Two quick clicks can both arrive before the button is disabled
    if (isSaving.current || !opened) return;
    isSaving.current = true;
    mutate(
      { ...changes, expected: { version: opened.version } },
      {
        onSuccess: () => {
          setOpen(false);
          toast.success(t("success"));
        },
        onError: (failure) => {
          if (getCode(failure) === "DRIVER_ARCHIVED") close(t("archived"));
          else if (failure.cause === 404) close(t("missing"));
        },
        onSettled: () => {
          isSaving.current = false;
        },
      },
    );
  }

  async function reload() {
    setReloading(true);
    const latest = await onReload();
    setReloading(false);
    // If it failed, keep what is typed and let the admin try again
    if (!latest) return;
    reset();
    if (latest.accountStatus === "ARCHIVED") close(t("archived"));
    else start(latest);
  }

  return (
    <>
      <Button
        {...disabledProps}
        className={cn(
          "h-auto min-h-11 py-2 whitespace-normal",
          disabledProps && "cursor-not-allowed opacity-60",
        )}
        aria-haspopup="dialog"
        onClick={() => {
          start(driver);
          setOpen(true);
        }}
      >
        {tActions("edit")}
      </Button>
      <Dialog
        open={isOpen}
        onOpenChange={(open) => {
          // Closing now would look like a cancel, but it may still be saved
          if (!isPending) setOpen(open);
        }}
        onOpenChangeComplete={(open) => {
          if (!open) reset();
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="max-h-[calc(100dvh-2rem)] grid-cols-1 gap-5 overflow-y-auto p-5 motion-reduce:animate-none sm:max-w-120 sm:p-6"
        >
          <DialogHeader className="gap-1 pe-10 wrap-break-word">
            <DialogTitle className="text-2xl leading-9">{t("title")}</DialogTitle>
            <DialogDescription>{t("description")}</DialogDescription>
          </DialogHeader>
          {opened && (
            <EditDriverForm
              // A reload starts again from the new values
              key={opened.key}
              profile={opened.profile}
              isSaving={isPending}
              isStale={isStale}
              onSave={save}
              onCancel={() => setOpen(false)}
            >
              {isStale && (
                <div className="flex flex-col items-start gap-2">
                  <ErrorBox error={t("changed")} />
                  <Button type="button" variant="outline" loading={isReloading} onClick={reload}>
                    {t("reload")}
                  </Button>
                </div>
              )}
              <ErrorBox error={problem && t(`errors.${problem}`)} />
            </EditDriverForm>
          )}
          {/* Last, so the first field gets the focus when the window opens */}
          <DialogClose
            disabled={isPending}
            render={<Button variant="ghost" size="icon" className="absolute end-4 top-4" />}
          >
            <X aria-hidden="true" />
            <span className="sr-only">{t("close")}</span>
          </DialogClose>
        </DialogContent>
      </Dialog>
    </>
  );
}
