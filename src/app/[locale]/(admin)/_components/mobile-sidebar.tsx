"use client";

import { Menu, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useDirection } from "@/components/ui/direction";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { AdminSidebar } from "./admin-sidebar";

export function MobileSidebar({ role }: { role?: string }) {
  const t = useTranslations("Admin.Sidebar");
  const direction = useDirection();
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        render={<Button variant="outline" size="icon" aria-label={t("open")} className="text-primary" />}
      >
        <Menu aria-hidden="true" className="size-5" />
      </SheetTrigger>
      <SheetContent
        side={direction === "rtl" ? "right" : "left"}
        showCloseButton={false}
        className="border-0! bg-sidebar data-[side=left]:w-72 data-[side=right]:w-72"
      >
        <SheetTitle className="sr-only">{t("section")}</SheetTitle>
        <AdminSidebar role={role} onNavigate={() => setOpen(false)} />
        <SheetClose
          render={
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("close")}
              className="absolute end-3 top-5.5 text-cream hover:bg-sidebar-accent active:bg-sidebar-accent"
            />
          }
        >
          <X aria-hidden="true" className="size-5" />
        </SheetClose>
      </SheetContent>
    </Sheet>
  );
}
