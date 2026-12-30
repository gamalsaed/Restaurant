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
import { useUpdateCustomer } from "@/features/admin-customers/_hooks/use-update-customer";
import { CustomerRequestError } from "@/features/admin-customers/_services/admin-customers-client.service";
import type {
  CustomerProfile,
  CustomerProfileChanges,
} from "@/features/admin-customers/_types/admin-customers.types";
import { ErrorBox } from "@/shared/components/error-box";
import type { EditCustomerDialogProps } from "../_types/customer-details.types";
import { EditCustomerForm } from "./edit-customer-form";

// 401, 403 and 404 aren't here, the page itself changes for those
function getProblem(error: Error) {
  if (error instanceof CustomerRequestError && error.code === "CUSTOMER_NOT_EDITABLE") {
    return "notEditable";
  }
  if (error.cause === 400 || error.cause === 415) return "invalid";
  // Without a status there was no answer, so it may have been saved
  return error.cause ? "failed" : "unknown";
}

export function EditCustomerDialog({
  userId,
  customer,
  onReload,
  disabledProps,
}: EditCustomerDialogProps) {
  const t = useTranslations("Admin.Customers.Details.Edit");
  const tActions = useTranslations("Admin.Customers.Details.Account");
  const [isOpen, setOpen] = useState(false);
  // The copy being edited. It only changes when the admin opens or reloads the form
  const [opened, setOpened] = useState<{ version: number; profile: CustomerProfile }>();
  const [isReloading, setReloading] = useState(false);
  const isSaving = useRef(false);
  const { mutate, isPending, isSuccess, error, reset } = useUpdateCustomer(userId, customer.id);

  // Next.js keeps this page when the admin leaves, so make it ready for next time
  useLayoutEffect(() => {
    return () => {
      isSaving.current = false;
      reset();
      setOpen(false);
    };
  }, [reset]);

  const start = ({ name, phoneNumber }: CustomerProfile) =>
    setOpened((current) => ({
      version: (current?.version ?? 0) + 1,
      profile: { name, phoneNumber },
    }));

  const isConflict =
    error instanceof CustomerRequestError && error.code === "CUSTOMER_CHANGED";
  // Not while saving or after it, our own change would look like someone else's
  const isStale =
    !isPending &&
    !isSuccess &&
    opened !== undefined &&
    (isConflict ||
      customer.name !== opened.profile.name ||
      customer.phoneNumber !== opened.profile.phoneNumber);
  const problem =
    error && !isConflict && error.cause !== 401 && error.cause !== 403 && error.cause !== 404
      ? getProblem(error)
      : undefined;

  function save(changes: CustomerProfileChanges) {
    // Two quick clicks can both arrive before the button is disabled
    if (isSaving.current || !opened) return;
    isSaving.current = true;
    mutate(
      { ...changes, expected: opened.profile },
      {
        onSuccess: () => {
          setOpen(false);
          toast.success(t("success"));
        },
        onError: ({ cause }) => {
          if (cause !== 404) return;
          // Gone, or archived by someone else. The page is about to show which
          setOpen(false);
          toast.error(t("missing"));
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
    start(latest);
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
          start(customer);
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
            <EditCustomerForm
              // A reload starts again from the new values
              key={opened.version}
              profile={opened.profile}
              email={customer.email}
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
            </EditCustomerForm>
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
