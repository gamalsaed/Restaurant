"use client";

import { Plus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useLayoutEffect, useRef, useState } from "react";
import type { UseFormSetError } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useCreateDriver } from "@/features/admin-drivers/_hooks/use-create-driver";
import { DriverRequestError } from "@/features/admin-drivers/_services/admin-drivers-client.service";
import {
  driverConflictFields,
  getCreateDriverProblem,
} from "@/features/admin-drivers/_utils/create-driver-errors.utils";
import { ErrorBox } from "@/shared/components/error-box";
import type { CreateDriverDialogProps, DriverFormValues } from "../_types/drivers.types";
import { CreateDriverForm } from "./create-driver-form";

export function CreateDriverDialog({ userId }: CreateDriverDialogProps) {
  const t = useTranslations("Admin.Drivers");
  const tCreate = useTranslations("Admin.Drivers.Create");
  const [isOpen, setOpen] = useState(false);
  // A new key gives an empty form
  const [formKey, setFormKey] = useState(0);
  const isSaving = useRef(false);
  const { mutate, isPending, error, reset } = useCreateDriver(userId);

  // Next.js keeps this page when the admin leaves, so no password may stay in it
  useLayoutEffect(() => {
    return () => {
      isSaving.current = false;
      reset();
      setOpen(false);
      setFormKey((key) => key + 1);
    };
  }, [reset]);

  // A taken email or username is shown under its field instead
  const problem =
    error && !(error instanceof DriverRequestError && error.code)
      ? getCreateDriverProblem(error)
      : undefined;

  function save(values: DriverFormValues, setError: UseFormSetError<DriverFormValues>) {
    // Two quick clicks can both arrive before the button is disabled
    if (isSaving.current) return;
    isSaving.current = true;
    const { name, username, email, phoneNumber, password } = values;
    mutate(
      { name, username, email, phoneNumber, password },
      {
        onSuccess: () => {
          setOpen(false);
          toast.success(tCreate("success"));
        },
        onError: (failure) => {
          if (!(failure instanceof DriverRequestError) || !failure.code) return;
          const { field, message } = driverConflictFields[failure.code];
          setError(field, { message: tCreate(`errors.${message}`) }, { shouldFocus: true });
        },
        onSettled: () => {
          isSaving.current = false;
        },
      },
    );
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        // Closing now would look like a cancel, but the account may still be made
        if (!isPending) setOpen(open);
      }}
      // Drops the last request, with its password
      onOpenChangeComplete={(open) => {
        if (!open) reset();
      }}
    >
      {/* The focus comes back here when the window closes */}
      <DialogTrigger render={<Button />}>
        <Plus aria-hidden="true" />
        {t("add")}
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        className="max-h-[calc(100dvh-2rem)] grid-cols-1 gap-5 overflow-y-auto p-5 motion-reduce:animate-none sm:max-w-160 sm:p-6"
      >
        <DialogHeader className="gap-1 pe-10 wrap-break-word">
          <DialogTitle className="text-2xl leading-9">{tCreate("title")}</DialogTitle>
          <DialogDescription>{tCreate("description")}</DialogDescription>
        </DialogHeader>
        <CreateDriverForm
          key={formKey}
          isSaving={isPending}
          onSave={save}
          onCancel={() => setOpen(false)}
        >
          <ErrorBox error={problem && tCreate(`errors.${problem}`)} />
        </CreateDriverForm>
        {/* Last, so the first field gets the focus when the window opens */}
        <DialogClose
          disabled={isPending}
          render={<Button variant="ghost" size="icon" className="absolute end-4 top-4" />}
        >
          <X aria-hidden="true" />
          <span className="sr-only">{tCreate("close")}</span>
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}
