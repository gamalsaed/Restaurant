import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useLayoutEffect, useRef } from "react";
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
import type { StaffMember } from "@/shared/_types/admin-staff.types";
import { type StaffSave, useSaveStaff } from "../_hooks/use-staff";
import { getStaffProblem } from "../_services/staff-client.service";
import { StaffForm } from "./staff-form";

type StaffDialogProps = {
  userId: string;
  // Without one, saving adds a new account
  opened?: StaffMember;
  formKey: number;
  open: boolean;
  // A state setter, so it never changes between renders
  onOpenChange: (open: boolean) => void;
};

export function StaffDialog({ userId, opened, formKey, open, onOpenChange }: StaffDialogProps) {
  const t = useTranslations("Admin.Staff");
  const isSaving = useRef(false);
  const { mutate, isPending, error, reset } = useSaveStaff(userId);

  // Next.js keeps this page when the owner leaves, so make it ready for next time
  useLayoutEffect(() => {
    return () => {
      isSaving.current = false;
      reset();
      onOpenChange(false);
    };
  }, [reset, onOpenChange]);

  function save(changes: StaffSave) {
    // Two quick clicks can both arrive before the button is disabled
    if (isSaving.current) return;
    isSaving.current = true;
    mutate(changes, {
      onSuccess: () => {
        onOpenChange(false);
        toast.success(t(opened ? "saved" : "added"));
      },
      onSettled: () => {
        isSaving.current = false;
      },
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(open) => {
        // Closing now would look like a cancel, but it may still be saved
        if (!isPending) onOpenChange(open);
      }}
      onOpenChangeComplete={(open) => {
        if (!open) reset();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="max-h-[calc(100dvh-2rem)] grid-cols-1 gap-5 overflow-y-auto p-5 motion-reduce:animate-none sm:max-w-143 sm:p-6"
      >
        <DialogHeader className="gap-1 pe-10 wrap-break-word">
          <DialogTitle className="text-2xl leading-9">{t(opened ? "editTitle" : "add")}</DialogTitle>
          <DialogDescription>{opened ? <bdi>{opened.email}</bdi> : t("addText")}</DialogDescription>
        </DialogHeader>
        <StaffForm
          key={formKey}
          opened={opened}
          isOwnAccount={opened?.id === userId}
          isSaving={isPending}
          error={error && t(`problems.${getStaffProblem(error)}`)}
          onSave={save}
          onCancel={() => onOpenChange(false)}
        />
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
  );
}
