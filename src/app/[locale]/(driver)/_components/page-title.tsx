import { ArrowLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { PageTitleProps } from "../_types/driver.types";

export function PageTitle({ title, description, backHref }: PageTitleProps) {
  const t = useTranslations("Driver");

  return (
    <div className="flex items-start gap-3">
      {backHref && (
        <Link
          href={backHref}
          aria-label={t("back")}
          className={buttonVariants({ variant: "outline", size: "icon" })}
        >
          <ArrowLeft aria-hidden="true" className="size-5 rtl:rotate-180" />
        </Link>
      )}
      <div className="min-w-0">
        <h1 className="text-2xl leading-11 font-bold">{title}</h1>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
    </div>
  );
}
