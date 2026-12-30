"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useLayoutEffect, useRef, type ReactNode } from "react";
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
import type { CategoryData } from "@/shared/_schemas/admin-categories.schema";
import type { AdminCategory } from "@/shared/_types/admin-categories.types";
import { useSaveCategory } from "../_hooks/use-categories";
import { CategoryForm } from "./category-form";

type CategoryDialogProps = {
  // Without one, saving adds a new category
  category?: AdminCategory;
  open: boolean;
  // A state setter, so it never changes between renders
  onOpenChange: (open: boolean) => void;
  onSaved?: (category: AdminCategory) => void;
  children?: ReactNode;
};

const errorKeys = new Map<unknown, "noAccess" | "missing" | "conflict">([
  [401, "noAccess"],
  [403, "noAccess"],
  [404, "missing"],
  [409, "conflict"],
]);

export function CategoryDialog({ category, open, onOpenChange, onSaved, children }: CategoryDialogProps) {
  const t = useTranslations("Admin.Categories.Form");
  const isSaving = useRef(false);
  const { mutate, isPending, error, reset } = useSaveCategory(category);

  // Next.js keeps this page when the admin leaves, so make it ready for next time
  useLayoutEffect(() => {
    return () => {
      isSaving.current = false;
      reset();
      onOpenChange(false);
    };
  }, [reset, onOpenChange]);

  function save(data: CategoryData) {
    // Two quick clicks can both arrive before the button is disabled
    if (isSaving.current) return;
    isSaving.current = true;
    mutate(data, {
      onSuccess: (saved) => {
        onSaved?.(saved.data);
        onOpenChange(false);
        toast.success(t("saved"));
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
        // Closing now would look like a cancel, but the category may still be saved
        if (!isPending) onOpenChange(open);
      }}
      onOpenChangeComplete={(open) => {
        if (!open) reset();
      }}
    >
      {children}
      <DialogContent
        showCloseButton={false}
        className="max-h-[calc(100dvh-2rem)] grid-cols-1 gap-6 overflow-y-auto p-5 motion-reduce:animate-none sm:max-w-143 sm:p-6"
      >
        <DialogHeader className="gap-1 pe-10 wrap-break-word">
          <DialogTitle className="text-2xl leading-9">{t("title")}</DialogTitle>
          <DialogDescription>{t("subtitle")}</DialogDescription>
        </DialogHeader>
        <CategoryForm
          // Another category, or a newer copy of it, starts with its own values
          key={category && `${category.id} ${category.updatedAt}`}
          category={category}
          onSave={save}
          isSaving={isPending}
          error={error && t(errorKeys.get(error.cause) ?? "error")}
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
