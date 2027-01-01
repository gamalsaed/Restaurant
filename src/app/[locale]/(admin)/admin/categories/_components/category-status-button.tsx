import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { AdminCategory } from "@/shared/_types/admin-categories.types";
import { ConfirmDialog } from "../../menu/_components/confirm-dialog";
import { useCategoryStatus } from "../_hooks/use-categories";

type CategoryStatusButtonProps = { userId: string; category: AdminCategory };

const errorKeys = new Map<unknown, "noAccess" | "missing" | "conflict">([
  [401, "noAccess"],
  [403, "noAccess"],
  [404, "missing"],
  [409, "conflict"],
]);

export function CategoryStatusButton({ userId, category }: CategoryStatusButtonProps) {
  const t = useTranslations("Admin.Categories.Status");
  const { mutate, isPending } = useCategoryStatus(userId);
  const isSaving = useRef(false);
  // A copy from the moment it was opened. If the list loads again meanwhile, the question
  // can't turn into the opposite one under the admin's finger
  const [opened, setOpened] = useState(category);
  const question = opened.isActive ? "off" : "on";

  function save() {
    // Two quick clicks can both arrive before the window closes
    if (isSaving.current) return;
    isSaving.current = true;
    mutate(opened, {
      onSuccess: ({ data }) => toast.success(t(data.isActive ? "on.done" : "off.done", { name: data.nameAr })),
      onError: ({ cause }) => toast.error(t(errorKeys.get(cause) ?? "error")),
      onSettled: () => {
        isSaving.current = false;
      },
    });
  }

  return (
    <ConfirmDialog
      title={t(`${question}.title`, { name: opened.nameAr })}
      text={t(`${question}.text`)}
      confirm={t(`${question}.confirm`)}
      cancel={t("cancel")}
      onConfirm={save}
      trigger={
        <Button
          variant="outline"
          className="min-w-0 px-3 text-xs lg:h-9"
          aria-label={t(category.isActive ? "off.label" : "on.label", { name: category.nameAr })}
          loading={isPending}
          // Or the keyboard loses its place while it saves
          focusableWhenDisabled
          onClick={() => setOpened(category)}
        >
          {t(category.isActive ? "off.button" : "on.button")}
        </Button>
      }
    />
  );
}
