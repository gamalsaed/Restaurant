"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DialogTrigger } from "@/components/ui/dialog";
import { CategoryDialog } from "./category-dialog";

export function CreateCategoryDialog() {
  const t = useTranslations("Admin.Categories.Form");
  const [open, setOpen] = useState(false);

  return (
    <CategoryDialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>
        <Plus aria-hidden="true" />
        {t("add")}
      </DialogTrigger>
    </CategoryDialog>
  );
}
