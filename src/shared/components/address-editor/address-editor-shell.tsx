import { useTranslations } from "next-intl";
import { Suspense } from "react";
import type { AddressEditorShellProps } from "@/shared/_types/address-editor.types";

export function AddressEditorShell({ title, description, children }: AddressEditorShellProps) {
  const t = useTranslations("AddressPage");

  return (
    <div className="flex flex-col gap-4.5 px-4 py-6 md:gap-6 md:px-7 md:py-10 xl:px-18">
      <p className="text-xs leading-4.25 font-bold text-primary">{t("eyebrow")}</p>
      <h1 className="text-[28px] leading-10.25 font-black md:text-[40px] md:leading-14.5">
        {title}
      </h1>
      <p className="text-[15px] leading-5.5 text-muted-foreground">{description}</p>

      <Suspense fallback={<div className="min-h-dvh" />}>{children}</Suspense>
    </div>
  );
}
