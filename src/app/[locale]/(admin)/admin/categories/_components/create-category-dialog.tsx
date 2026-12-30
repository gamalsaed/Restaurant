"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DialogTrigger } from "@/components/ui/dialog";
import type { AdminCategory } from "@/shared/_types/admin-categories.types";
import { CategoryDialog } from "./category-dialog";

type CreateCategoryDialogProps = {
  variant?: "default" | "outline";
  onSaved?: (category: AdminCategory) => void;
};

export function CreateCategoryDialog({ variant, onSaved }: CreateCategoryDialogProps) {
  const t = useTranslations("Admin.Categories.Form");
  const [open, setOpen] = useState(false);

  return (
    <CategoryDialog open={open} onOpenChange={setOpen} onSaved={onSaved}>
      <DialogTrigger render={<Button variant={variant} className="self-start" />}>
        <Plus aria-hidden="true" />
        {t("add")}
      </DialogTrigger>
    </CategoryDialog>
  );
}
