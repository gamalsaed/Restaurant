import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { StaffMember } from "@/shared/_types/admin-staff.types";
import { ConfirmDialog } from "../../menu/_components/confirm-dialog";
import { useSaveStaff } from "../_hooks/use-staff";
import { getStaffProblem } from "../_services/staff-client.service";

export function StaffStatusButton({ userId, member }: { userId: string; member: StaffMember }) {
  const t = useTranslations("Admin.Staff");
  const { mutate, isPending } = useSaveStaff(userId);
  const isSaving = useRef(false);
  // A copy from the moment it was opened. If the list loads again meanwhile, the question
  // can't turn into the opposite one under the owner's finger
  const [opened, setOpened] = useState(member);
  const question = opened.isActive ? "suspend" : "reactivate";
  const button = member.isActive ? "suspend" : "reactivate";

  function save() {
    // Two quick clicks can both arrive before the window closes
    if (isSaving.current) return;
    isSaving.current = true;
    mutate(
      { opened, data: { isActive: !opened.isActive } },
      {
        onSuccess: ({ data }) => toast.success(t(`${question}.done`, { name: data.name })),
        onError: (error) => toast.error(t(`problems.${getStaffProblem(error)}`)),
        onSettled: () => {
          isSaving.current = false;
        },
      },
    );
  }

  return (
    <ConfirmDialog
      title={t(`${question}.title`, { name: opened.name })}
      text={t(`${question}.text`)}
      confirm={t(`${question}.confirm`)}
      cancel={t("cancel")}
      onConfirm={save}
      trigger={
        <Button
          variant="outline"
          className="min-w-0 px-3 text-xs lg:h-9"
          aria-label={t(`${button}.label`, { name: member.name })}
          loading={isPending}
          // Or the keyboard loses its place while it saves
          focusableWhenDisabled
          onClick={() => setOpened(member)}
        >
          {t(`${button}.button`)}
        </Button>
      }
    />
  );
}
